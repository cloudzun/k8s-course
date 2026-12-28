"use strict";

module.exports = {
  "slide-01":
    "【讲解要点】第 18 章是整门课程的“总装演习”：不再孤立地讲某一个资源对象，而是把第 4 到第 17 章的核心能力串联起来，交付一套完整的 WordPress 生产架构。入口层全面采用 Envoy Gateway v1.10.0 实现 Gateway API，彻底告别已退役的 ingress-nginx。\n【实验衔接】本章与实验 11（6 个 Lab）一一对应，强烈建议把这章当成毕业答辩项目——听懂架构决策后再独立跑通整套清单。\n【建议时长】2 分钟｜过渡：先看本章 6 项学习目标，明确从设计、总装、验证到 Operator 扩展的全景路线。",

  "slide-02":
    "【讲解要点】6 项学习目标按真实项目生命周期编排：架构拆解 → 分层总装 → 存储边界研判 → 三层实证验证 → 规范安全清理 → CRD 与 Operator 进阶。重点提醒大家，架构能力不仅体现在“装得起来”，更体现在“懂边界、能验证、清得干净”。\n【互动/举例】可以请学员对照目录数一数，本章一共复用到了前面多少章的知识（StatefulSet、Secret、PVC、Gateway API、HPA、PDB、NetworkPolicy），直观感受全书的知识闭环。\n【建议时长】2 分钟｜过渡：先进入第一部分——拿到一个博客站需求，架构师第一步该怎么拆解？",

  "slide-03":
    "【讲解要点】真实业务交付永远从需求出发，而不是先盲目写 YAML。本节要把“域名访问、文章不丢、大促扩容、防横向渗透”这四句人话，翻译成清晰的分层架构，坚持“无状态应用与有状态数据分离”的铁律。\n【互动/举例】提醒初学者常见反模式：为了图省事把 Nginx、PHP 和 MySQL 塞进同一个 Pod，结果扩容前端连带着多起了一堆空数据库，数据直接裂脑。\n【建议时长】1 分钟｜过渡：下一页用一张五问决策表，把业务需求逐条映射成 Kubernetes 原生资源。",

  "slide-04":
    "【讲解要点】这张表是整章的总纲：数据落到 MySQL StatefulSet 加独立 PVC；凭据用 Secret 零明文注入；前端用 Deployment 配合探针、preStop 和 HPA/PDB；外部流量交给 Gateway API（Envoy Gateway v1.10.0）；东西向靠 NetworkPolicy 精确锁死 3306 端口。\n【避坑/CKA 提示】架构拆解的过程其实也是 CKA 综合大题的解题思路：看到“稳定标识+持久化”想 StatefulSet，看到“最小权限隔离”想 NetworkPolicy，看到“七层域名路由”想 Gateway API。\n【建议时长】3 分钟｜过渡：把表里的五大决策画到同一张拓扑图里，看看流量与数据究竟怎么走。",

  "slide-05":
    "【讲解要点】教大家按“一条入口、两层分离、一道闸门”读懂整张架构图：外部请求经 wp.example.com 进入 Envoy Gateway 管理的 Gateway 与 HTTPRoute，路由到 wordpress ClusterIP Service 再分发至多副本前端；前端访问 MySQL 时必须穿过 NetworkPolicy 白名单闸门，仅放行 3306 与 DNS 53，MySQL 底层则通过 Headless Service 与独立 PVC 保证数据持久。\n【互动/举例】指着图上的橙色隔离框提问：“如果黑客攻破了同集群里另一个命名空间的测试容器，他能直连到我们的 mysql-0 吗？”答案是不能，因为有默认拒绝和白名单闸门。\n【建议时长】4 分钟｜过渡：蓝图定稿，进入第二部分——按“数据 → 应用与入口 → 弹性与防护”逐层总装。",

  "slide-06":
    "【讲解要点】落地顺序非常有讲究，遵循“自底向上依赖先行”的工程逻辑：先起有状态数据层并验通数据库，再部署前端和 Gateway API 入口，最后叠加 HPA、PDB、探针与 NetworkPolicy 等生产护城河。\n【实验衔接】这个三层落地顺序与实验 11 的 Lab 1 到 Lab 6 严格同步，每完成一层就先验一层，出问题能把定位范围压缩在当前层内。\n【建议时长】1 分钟｜过渡：先从最底层、也是最不能丢数据的 MySQL 数据层开始装配。",

  "slide-07":
    "【讲解要点】拆解数据层四件套各自的职责：Secret mysql-pass 杜绝清单明文密码（生产衔接 ESO 与 KMS v2）；Headless Service（clusterIP: None）赋予 mysql-0 稳定 DNS 记录；volumeClaimTemplates 让每个副本绑定专属 PVC，Pod 漂移重建依然找回原数据。\n【避坑/CKA 提示】务必讲清为何严禁用 Deployment 跑数据库：Deployment 副本共享同一个 PVC 模板且 Pod 名随机，滚动更新时极易发生两个 MySQL 进程同时读写同一块数据卷导致锁死或表损坏。\n【建议时长】3 分钟｜过渡：数据库就绪后，装配无状态 WordPress 前端和现代 Gateway API 访问入口。",

  "slide-08":
    "【讲解要点】左侧 WordPress Deployment 通过服务名 mysql 连接数据库，配齐 startup/readiness 探针与 preStop sleep 5；右侧访问层采用 Envoy Gateway v1.10.0，通过 wp-gateway 与 wordpress-route 承接 wp.example.com 流量。实操中注意以幂等清单显式声明 GatewayClass eg，确保不同集群重复执行不报错。\n【避坑/CKA 提示】2026-12 GCP 裸机/kubeadm 实测必提：无云端 LoadBalancer 控制器时，Gateway 状态会出现 AddressNotAssigned，属于正常裸机现象，可用 Envoy 代理 Service 的 NodePort 或 ClusterIP 配合 Host 头完成 curl 验证。\n【建议时长】4 分钟｜过渡：页面已经能打开了，接下来看流量暴涨时怎么扩缩容，以及最容易踩雷的存储访问模式边界。",

  "slide-09":
    "【讲解要点】先点出新版命令语法：kubectl autoscale 已改用 --cpu=60%（旧 --cpu-percent 已弃用）。更关键的是下半页的存储架构铁律：实验环境用 local-path-provisioner 提供的是 ReadWriteOnce（RWO）卷，只能挂载到单个节点，WordPress 扩到 5 副本时如果调度到别的节点会直接卡死挂载。\n【互动/举例】引导学员思考生产解法：要么换成 NFS/CephFS/云文件存储这类 RWX 共享卷，要么更云原生——把用户上传图片与媒体文件直传 S3/GCS/MinIO 对象存储，让 Web 层彻底无状态化，真正实现跨节点自由扩缩。\n【建议时长】4 分钟｜过渡：能访问、能扩容还不够，下一页补齐“敢上生产”的最后五层防护护城河。",

  "slide-10":
    "【讲解要点】这一页是“玩具 Demo”与“生产系统”的分水岭：探针加 preStop 守住发布零 502；PDB minAvailable: 1 防止节点 drain 打空前端；NetworkPolicy 默认拒绝入站并显式放行 DNS 53；ResourceQuota 与 PSA v1.38 管住租户边界；cert-manager 与定期备份兜底证书和灾备。\n【实验衔接】实验 11 Lab 6 专门提供 PDB、ResourceQuota 与 NetworkPolicy 的进阶生产化演练，课后结合教材 §18.3.2 的 12 项上线 Checklist 逐条对照。\n【建议时长】3 分钟｜过渡：所有清单都 apply 完了，千万别只看 kubectl get pods 是 Running 就宣布上线——看三层验证体系。",

  "slide-11":
    "【讲解要点】强调“交付即实证”的工程标准，必须用三层测试证明三项承诺：① 全链路验证看 HTTPRoute 的 Accepted 和 ResolvedRefs 全为 True 且 curl 返回安装页；② 持久化验证强删全部 WordPress 和 MySQL Pod 后确认文件与博文仍在；③ 扩展与隔离验证压测 HPA 扩容，并用无关临时 Pod 测试连 mysql:3306 确认被 NetworkPolicy 拦截。\n【避坑/CKA 提示】很多学员做完实验只验“通不通”，漏验“删 Pod 丢不丢数据”和“NetworkPolicy 到底有没有生效”，上线后遇到节点重启才发现数据全写在容器临时层里。\n【建议时长】3 分钟｜过渡：业务验证通过后，如果要下线整套环境，能直接一把 delete ns 吗？看规范清理顺序。",

  "slide-12":
    "【讲解要点】规范清理遵循“先入口、再应用、后数据、最后凭据”四步倒序：先删 HTTPRoute、Gateway 和 HPA 切断外部请求并停止自动拉起新副本；再删工作负载与 Service；第三步面对 PVC 必须按下暂停键人工复核备份；最后清理 Secret、策略与 Namespace。\n【避坑/CKA 提示】高危警示：local-path-provisioner 默认回收策略是 Delete，一旦执行 kubectl delete pvc，宿主机上的 MySQL 数据目录会被物理清空且不可逆，生产下线前务必先快照备份。\n【建议时长】2 分钟｜过渡：细心的同学会发现，刚才用的 Gateway 和 HTTPRoute 并不是 K8s 内置对象——它们靠什么扩展出来？看 CRD 与 Operator。",

  "slide-13":
    "【讲解要点】把本章实战自然升华到云原生扩展机制：CRD 只是向 API Server 注册“新名词”和 Schema 校验规则（相当于建了一张空表），真正赋予生命力的是 Operator 控制器——它把资深运维的 SOP 写成代码。用表格对比 Envoy Gateway、cert-manager、Prometheus 和数据库 Operator，再用一句话划清边界：Helm 解决 Day 1 安装打包，Operator 解决 Day 2 持续自愈运维。\n【避坑/CKA 提示】CRD 与 Operator 概念及排查已纳入 2026–2027 新版 CKA 考纲，理解“声明 CR 只是写期望状态、干活的是后台控制器”是排查一切 CRD 故障的前提。\n【建议时长】3 分钟｜过渡：Operator 后台的控制器代码究竟怎么运转、为什么如此稳定？看下一页调和循环全景。",

  "slide-14":
    "【讲解要点】顺着 ① 到 ⑤ 走通 controller-runtime 架构：用户提交 CR 落库 etcd 后，Informer 用 List/Watch 维护本地只读缓存避免打爆 API Server；Event Handler 过滤变更并把 ns/name 键投入限速去重的 WorkQueue；核心 Reconcile 函数对比期望与现状、执行最小变更并回写 Status.Conditions。\n【避坑/CKA 提示】牢记两大重点：一是 Reconcile 必须幂等（跑 1 次和跑 100 次结果一致）；二是考场排查 CRD 故障的四步法——get crd 找资源、explain/describe 看 Schema 与 Conditions、logs 追 Operator 控制器报错。\n【建议时长】4 分钟｜过渡：全书实战和扩展原理都已讲透，最后梳理配套实验 11 的 6 个 Lab 安排。",

  "slide-15":
    "【讲解要点】梳理实验 11 从 Lab 1 到 Lab 6 的完整节奏：Lab 1–2 搭起数据库与 WordPress，Lab 3 实测 HPA 与 local-path RWO 边界，Lab 4 用 Envoy Gateway v1.10.0 配置 wp-gateway 与 wordpress-route 完成域名发布，Lab 5 做持久化破坏性测试和按序清理，Lab 6 叠加全套生产防护。\n【实验衔接】提醒学员注意 2026-12 GCP v1.38 实测经验：执行 Lab 4 时务必确认 GatewayClass eg 已幂等创建，若裸机集群 Gateway 显示 AddressNotAssigned，直接通过 Envoy Service 入口加 Host 头验通即可。\n【建议时长】2 分钟｜过渡：用一页小结为整个 WordPress 全流程总装画上句号。",

  "slide-16":
    "【讲解要点】带着学员做全书能力收束：从数据与应用分离、Envoy Gateway v1.10.0 现代入口、local-path RWO 跨节点存储边界，到五层防护与三层验证、倒序安全清理，再到 CRD/Operator 幂等调和循环——走到这一页，大家已经具备独立交付生产级云原生应用的能力。\n【互动/举例】鼓励学员：“独立合上书跑通实验 11 的那一刻，你就已经超越了纸上谈兵，离拿下 CKA 只差考场策略打磨。”\n【建议时长】2 分钟｜过渡：通过最后 6 道综合思考题做一次全链路架构复盘。",

  "slide-17":
    "【讲解要点】逐题点明关键采分点：第 1 题考无状态 vs 有状态标识与独享 PVC；第 2 题考 local-path RWO 跨节点挂载冲突及 RWX/对象存储解法；第 3 题直指 HTTPRoute 的 Accepted 与 ResolvedRefs；第 4 题考防脏流量与防误删数据；第 5 题强调 NetworkPolicy 别忘放行 53/UDP+TCP；第 6 题串起 CRD 定义、Operator 控制器与幂等 Reconcile。\n【避坑/CKA 提示】这 6 道题几乎囊括了 CKA 全部五个考试域的核心考点，课后务必亲手写出第 5 题的 NetworkPolicy YAML 检验是否踩了短横线坑。\n【建议时长】3 分钟｜收尾：第 18 章综合实战圆满完成，下一章进入全书收官之战——第 19 章新版 CKA 考试指南。"
};
