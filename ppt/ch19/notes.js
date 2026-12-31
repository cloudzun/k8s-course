"use strict";

module.exports = {
  "slide-01":
    "集群维护好了，但如果半夜两点线上突然报警，你连系统里面正在发生什么都看不清，那就等于蒙着眼睛开车。传统虚拟机时代，出事了我们还能 SSH 登机器去 tail 日志，但在 Kubernetes 里，Pod 随时会崩溃重建、甚至直接漂移到另一台节点上，老案发现场转眼就被清理掉了。\n\n第 19 章《可观测性：监控、日志与事件》，就是帮大家给集群装上一双“透视眼”。它不仅是生产排障的数据底座，更直接支撑 CKA 考试里权重最高的域 5，占比高达 30%。今天我们会把指标、日志、追踪、事件四大信号，以及 OpenTelemetry 加 LGTM 现代落地栈一次打通，翻到下一页看看学习目标。",

  "slide-02":
    "这 7 条学习目标听起来点多，其实结构特别清晰，就是“三大支柱加一个事件面，再用一套统一栈串起来”。我们会先理清四大信号各自解决什么问题，然后依次深挖指标体系、日志铁律和事件审计的边界，最后用 OpenTelemetry 把 Prometheus、Loki、Tempo 和 Grafana 拼成一键跳转的排障闭环。\n\n动手方面，本章横跨三个实验：实验 07 练 metrics-server 和 kubectl top，实验 20 练排障取证，有余力的同学强烈建议敲完进阶实验 19，亲手在集群里把 Prometheus、Loki 和 Grafana 大盘搭起来。我们进入第一小节，先建全局视野。",

  "slide-03":
    "传统监控只回答“CPU 和内存高不高”，但在微服务动辄几十跳的调用链里，光看资源曲线根本定位不了未知故障。可观测性真正要回答的是：我们能不能只靠系统吐出来的外部信号，就把内部发生的未知根因推理出来？\n\n大家一定要养成“按问题选信号”的条件反射，别一出事就把所有面板瞎点一遍。打个看病的比方：Metrics 指标就像心率体温监护仪，告诉你现在到底正不正常；Events 事件像护士刚记的用药变更单，告诉你集群刚才对 Pod 做了什么动作；Traces 追踪就像全身血管造影，一眼看出请求慢在哪一截下游；Logs 日志则是详细的化验单，把代码报错堆栈清清楚楚打出来。下一页我们看这四个信号怎么在集群里连成一张网。",

  "slide-04":
    "大家顺着这张架构图从上往下看。最顶层是三大数据源：业务容器自己吐出 stdout 日志、/metrics 指标和 OTLP 追踪数据；宿主机上的 kubelet 和容器运行时产出节点资源与容器日志文件；控制面 API Server 则产出对象状态变更 Event 和安全审计 Audit。中间层由 Prometheus、Loki、Tempo 和 API Server 各守一摊，既控制了存储成本，又各取所长。\n\n最关键的威力在最底层——四大信号绝对不是四座孤岛，而是靠统一的 namespace、pod 和 traceID 标签在 Grafana 里织成了一张证据网。排障时牢记这个黄金顺序：先由 Metrics 告警发现延迟或错误率飙升，接着查 Events 确认是不是有 Pod 重启、驱逐或拉镜像失败，再借 traceID 打开 Traces 火焰图锁定慢在哪一跳下游，最后下钻 Logs 看具体的异常堆栈。记住这个节奏，你查问题就能比别人快出一个量级。",

  "slide-05":
    "下面我们先深挖第一个信号——指标与告警设计。这一节会递进拆解四个核心问题：第一，彻底划清 metrics-server 和 Prometheus 的边界；第二，看懂 Prometheus 生态怎么把全集群指标收编进来；第三，拿下高频 PromQL、ServiceMonitor 以及最致命的高基数内存陷阱；第四，用 RED 和 USE 方法论配合 Alertmanager 收敛规则，彻底告别告警疲劳。\n\n大家带着一个很实际的问题进入下一页：既然装完 metrics-server 就能敲 kubectl top、也能驱动 HPA 自动扩缩容了，那生产环境为什么还要费那么大劲再装一套 Prometheus？我们马上看答案。",

  "slide-06":
    "很多初学者刚上手 Kubernetes 时，最容易把 metrics-server 和 Prometheus 搞混，甚至以为装了 Prometheus 就可以删掉 metrics-server。其实它们是两条完全不同、互不替代的指标链路。\n\nmetrics-server 实现的是 Core Metrics API，也就是 metrics.k8s.io，它的定位非常克制：只在内存里保留最近大约一分钟的实时 CPU 和内存快照，不落盘、没历史趋势、也不支持告警和大盘，专职服务 kubectl top 命令和第 7 章学过的 HPA、VPA。而 Prometheus 是真正的生产级时序监控中枢，带本地 TSDB 持久化，还能对接 Thanos、Mimir 或 VictoriaMetrics 存上几个月的历史趋势，靠 PromQL 做复杂聚合，再联动 Alertmanager 报警。所以正式生产永远是双轨并行。另外千万别漏掉底部的 kube-state-metrics，它不采 CPU 和内存，专门把 API Server 里的副本数、Pod 是否 Pending 这类对象状态翻译成指标，没有它你连“副本不足”这种基础告警都写不出来。",

  "slide-07":
    "来看 Prometheus 的完整生态架构。Prometheus 采用的是经典的 Pull 主动拉取模型，定时去访问各个目标暴露的 /metrics 接口。相比客户端主动推送，拉模式不仅配置集中好管理，而且目标进程一旦挂了，Prometheus 抓不到数据，天然就会给你产生一个 up 等于 0 的存活指标。\n\n从左往右看，这四类数据源缺一不可：kubelet 内置的 cAdvisor 负责容器级 CPU、内存和网络；node-exporter 以 DaemonSet 跑在每台宿主机上，采磁盘 IO、负载和网卡丢包；kube-state-metrics 负责对象元数据状态；业务 Pod 自己暴露 QPS、错误率和延迟直方图。在 Kubernetes 里 Pod IP 天天变，靠谁发现目标？靠 Prometheus Operator 提供的 ServiceMonitor 和 PodMonitor 声明式配置自动发现并热加载。生产落地不用自己一个个手拼 YAML，直接用 Helm 部署 kube-prometheus-stack，就能把图上这一整套外加开箱即用的大盘和默认告警规则一次拉齐。",

  "slide-08":
    "指标采进来了，日常值班写 PromQL 掌握这几条套路就能覆盖八成场景。第一条算节点 CPU 使用率，注意 node_cpu_seconds_total 是只增不减的 Counter 计数器，绝不能直接拿来减，必须先包一层 rate() 算出每秒增量速率，再用 100 减去空闲占比；第二条是经典 5xx 错误率，分子分母同窗口相除；第三条算 P99 延迟，靠 histogram_quantile 配合 _bucket 分桶和 by (le) 聚合。顺便补充一个实战细节：评估 Pod 会不会 OOM，别只看普通内存 usage，要看 container_memory_working_set_bytes 除以内存 limit，这个值才最贴近 Linux 内核触发 OOMKilled 的真实水位。右边是 ServiceMonitor 骨架，特别注意 labels 要匹配 Prometheus 的选择器，port 要写 Service 里的端口名而不是端口号。\n\n这页最值钱的避坑点在底部：警惕高基数陷阱！Prometheus 里每多一种“指标名加标签值”的组合，内存里就多一条时间序列。讲个真实生产惨案：某电商团队上线新网关指标，直接把带动态订单号的原始路径 /api/orders/202612280001 塞进了 path 标签。短短十分钟，活跃时间序列飙破 180 万条，把 16 GiB 内存的 Prometheus 每隔二十分钟就打爆一次 OOMKilled 退出码 137，全集群告警集体失明！修复办法是在网关层把路径归一化成 /api/orders/:id 模板，高基数明细老老实实留给 Logs 和 Traces，绝不要塞进 Metrics 标签里。",

  "slide-09":
    "监控最忌讳“把几百张曲线全堆在大盘上”，真出事反而找不到重点。业界最成熟的做法是按两层拆解：对外看业务和用户体验，用 RED 方法论，盯紧 Rate 请求速率、Errors 错误率和 Duration 延迟分布；对内看节点、磁盘、网络和 etcd 这些底层基础设施，用 USE 方法论，盯紧 Utilization 利用率、Saturation 饱和度排队比如 CPU Throttling 或 etcd fsync 延迟，以及系统 Errors 错误。一句话记牢：对外 RED 看客户爽不爽，对内 USE 看机器快不快撑爆。\n\n右边是防告警疲劳的命门。每天钉钉群里弹两百条告警，结果就是大家全员免打扰，真 P0 来了没人看。分享一个真实案例：某机房交换机闪断，worker-04 失联了三分钟，因为 Alertmanager 没配分组和抑制，值班群瞬间炸出三百多条 PodUnhealthy、EndpointDown 告警，值班同学翻了十分钟群消息才发现根因只是单台节点失联。所以生产必须落实四条收敛：分级路由只让影响用户的 P0 或 SLO 违背半夜打电话；规则必配 for 窗口比如 5 分钟防毛刺；用 group_by 把五十条同类告警打包成一条；配好 inhibit_rules，一旦触发 NodeNotReady 就自动抑制该节点下所有衍生 Pod 告警，同时每条告警强制带上 runbook_url 处置手册链接。",

  "slide-10":
    "指标告诉你“出事了、错误率飙高了”，但想要看清“业务代码到底报了什么异常堆栈”，就得马上切换到第二个信号——日志。在 Kubernetes 动态调度的环境里，容器随时会被销毁重建，传统的虚拟机思维——让应用自己往本地 /var/log/app.log 里狂写文件、再登机器去翻——已经彻底行不通了。\n\n这一节我们把四个核心问题讲透：kubectl logs 的必考排障参数、为什么 stdout 和 stderr 是唯一铁律、DaemonSet 与 Sidecar 两种集中采集怎么取舍，以及现代云原生为什么越来越多人从 ELK 转向 Grafana Loki。我们先看命令行取证和底层落盘路径。",

  "slide-11":
    "先死磕 kubectl logs 最要命的一个参数：--previous，简写 -p。当你看到一个 Pod 陷入 CrashLoopBackOff 反复崩溃重启时，直接敲 kubectl logs 看到的其实是刚刚拉起来的新容器，经常连一行报错都没有；必须加上 --previous，才能抓到上一个已经挂掉的容器临终前吐出的真实异常堆栈！如果是多容器或者带原生 Sidecar 的 Pod，配合 -c 指定容器名；想同时盯多个副本，可以用 -l 按标签再加 --prefix 聚合输出。另外务必牢记一个硬边界：Pod 一旦被删掉，节点上的本地日志文件就会被垃圾回收，kubectl logs 彻底失效，这就是生产必须做集中日志存储的根本原因。\n\n再讲清底层落盘路径，大家千万别被老教材的 Docker 路径误导了。在我们 2026 年对齐的 containerd v2.4.3 运行时环境里，容器写到 stdout 和 stderr 的标准输出，会被 containerd 按 CRI 格式统一落盘在宿主机的 /var/log/pods 目录，并自动软链到 /var/log/containers，由运行时和 kubelet 按配置大小和份数自动轮转，再也不用像老式 Docker 那样翻 /var/lib/docker/containers，也不用自己在镜像里折腾 logrotate。如果应用乱写容器内普通文件或 emptyDir，不但 kubectl logs 看不见，还极易打满节点磁盘触发 DiskPressure 驱逐。最后记住：生产日志优先输出单行 JSON 并带上 trace_id，默认关掉 DEBUG，严禁把密码和 Token 打进日志。",

  "slide-12":
    "既然 Pod 被删本地日志就丢，生产上怎么把全集群几十上百台节点的日志集中收走？主流就两种模式。95% 的云原生应用一律选 DaemonSet 节点级采集：每台宿主机只跑一个轻量 Agent，比如 OTel Collector、Grafana Alloy、Vector 或 Fluent Bit，统一尾随读取宿主机 /var/log/containers 里指向 containerd v2.4.3 的 CRI 日志，再推送到集中存储。这样做对业务代码零侵入，资源消耗只跟节点数量成正比，跟节点上跑了几个 Pod 没关系。而 Sidecar 模式只留给那些源码改不动、死活非要把日志写进几个本地文件的遗留老应用，在 Pod 里多挂一个辅助容器共享 emptyDir 转发出去，优先用第 4 章学过的原生 Sidecar，但缺点很明显，资源开销随 Pod 数翻倍。\n\n存到哪儿？看下方 Loki 和 Elasticsearch 的对比。Elasticsearch 全文倒排索引非常强，适合复杂模糊关键词检索和安全取证，但吃内存、吃磁盘、运维贵；Grafana Loki 号称“日志界的 Prometheus”，它只给 namespace、app、env 这类低基数标签建索引，正文日志块压缩后直接扔进 S3 或 OSS 对象存储，存储成本只有 ELK 的五分之一到十分之一！配合 LogQL 先按标签框定范围，再用管道解析 JSON 过滤 status 大于等于 500，不仅省钱，还能和 Prometheus、Tempo 在 Grafana 里同屏无缝下钻，成了现在云原生的首选组合。",

  "slide-13":
    "指标和日志都齐备了，下面进入本章的收官板块。我们会先辨析一对特别容易混淆的概念——排障神助攻 Events 和安全合规账本 Audit Logs；然后把目光投向如今 CNCF 统一可观测性的事实标准 OpenTelemetry 和 LGTM 架构。\n\n讲架构前大家可以先琢磨一个很多中大厂都踩过的痛点：早期业务代码里同时接了 Prometheus SDK、Jaeger SDK 和某商业日志插件，几年后公司想降本，把 Jaeger 换成 Tempo、把 ES 换成 Loki，结果发现几百个微服务全要改代码、重新测试发版，根本推不动！怎么才能彻底解耦？我们一页页揭晓。",

  "slide-14":
    "先彻底分清 Events 和 Audit Logs，用页尾一句话就能一刀切开：Events 回答“集群对象发生了什么状态变化”，是给运维排障用的；Audit Logs 回答“谁在什么时间对 API Server 做了什么操作、结果如何”，是给安全审计和合规取证用的。\n\n排障时用好 Events 极其提效。记住两条高频命令：kubectl get events -A --sort-by=.lastTimestamp 按时间顺序拉出全集群最新动态，再配个 --field-selector type=Warning 一秒过滤出红色告警。常见的 FailedScheduling、ErrImagePull、Unhealthy、Killing、BackOff 全都在这里一目了然。但这里有个巨大的生产坑：Kubernetes 默认把 Event 存在 etcd 里，TTL 只有大约 1 小时就会被自动回收！所以出故障一定要“趁热看”；要想第二天复盘还能查到半夜三点的调度记录，生产必须部署 event-exporter 或利用 OTel Collector 的 k8sobjects receiver 把事件持久化进 Loki 或 ES。而右边的 Audit Logs 默认是不开的，需要在 kube-apiserver 启动参数里配置 --audit-policy-file，按 None、Metadata、Request 到 RequestResponse 四个级别记录。半夜生产 Secret 被人误删了，追查谁干的、从哪个 IP 操作的，就得靠它。",

  "slide-15":
    "这就是回答刚才解耦难题的现代标准答案——OpenTelemetry 加上 Prometheus、Loki、Tempo 和 Grafana 组成的 LGTM 统一可观测性栈。OpenTelemetry 也就是 OTel，统一了 Metrics、Logs、Traces 三大信号的传输协议 OTLP，以及跨服务透传的 W3C traceparent 请求头标准。\n\n大家顺着图看它的架构精妙之处：最左侧的业务 Pod 只需要接入一次 OTel SDK 或自动插桩，统一通过 4317 端口把 OTLP 数据发给中间的 OTel Collector 网关；右边无论你把底层存储从 Jaeger 换成 Tempo，还是从 ES 换成 Loki，只需要改 Collector 的 Exporter 路由配置，几百个微服务业务代码一行都不用改！顺便提一个前沿趋势，如果遇到实在改不动源码的老服务，现在业界还会引入 eBPF 零侵入插桩，比如 Cilium Hubble 观测四七层网络流和 DNS 失败、Grafana Beyla 自动抓 HTTP 和 gRPC 的 RED 指标来快速消除盲区。数据全部汇聚到 Grafana 后，最惊艳的体验就是一键联动闭环：在 PromQL 看到 P99 延迟尖峰，点一下上面的 Exemplar 范例点直接跳进 Tempo 瀑布图，再通过 Derived Fields 按 traceID 一键拉出 Loki 里同一条请求的完整报错日志。",

  "slide-16":
    "我们把分布式追踪和 OTel Collector 放大细看。先看上半部分的 Trace 瀑布图，直观感受它定位瓶颈的威力：一条用户下单请求总耗时 120 毫秒，如果只看业务均值你根本不知道慢在哪；展开 Span 一眼就看穿了——Envoy Gateway 做 TLS 终止只花 5 毫秒，stock-api 扣库存 40 毫秒也正常，偏偏下游 MySQL 一条慢查询吃掉了 95 毫秒，占总耗时 79%，直接锁定缺索引或锁等待！\n\n在高并发线上环境，全量存追踪数据太烧钱，但传统头部采样在一进门就随机扔掉 99%，极容易把偏偏报错的那 1% 给扔了。OTel Collector 的尾部采样 Tail Sampling 就非常聪明：等整条调用链在内存里拼完整了再做决定，正常 200 毫秒内的请求只留 1% 省成本，但所有报错和超长慢请求 100% 保留，绝不漏掉案发现场。下面看 Collector 的三段式 Pipeline：receivers 负责收、processors 负责洗和打标、exporters 负责分发。写配置时有两个老运维实战细节：第一，memory_limiter 必须放在 processors 链最前面，防止流量突发把 Collector 自己打 OOM；第二，启用 k8sattributes 处理器，它会自动给所有遥测数据注入 namespace、pod、node 和 deployment 标签，完全省去业务代码手工拼接的麻烦。",

  "slide-17":
    "前面把理论和工具栈都讲透了，现在我们来一场真实线上故障的实战串烧，看看四信号是怎么配合闭环定位“订单 API 突发 502 与延迟暴增”的，这也正好预热下一章的排障框架。\n\n第一步，Prometheus 监控触发 OrderApiHighErrorRate 告警，5xx 错误率冲破 1%，由 Metrics 拉响警报；第二步，不要盲目去重启 Pod，立刻敲 kubectl get events -n prod 按时间排序，马上看到某个副本连续冒出 Unhealthy 就绪探针失败，紧接着 BackOff 和 Killing，一秒锁定问题 Pod；第三步，对这个 Pod 敲 kubectl logs --previous 或者在 Loki 用 LogQL 过滤，立刻抓到上次崩溃临终前吐出的 Java OutOfMemoryError 报错堆栈；第四步，拿指标和追踪做双佐证——敲 kubectl top pod 或看 Grafana Working Set 曲线，确认内存卡在 508Mi 紧贴 512Mi 的 limit，如果同时伴随超时慢请求，就点开 Tempo 火焰图看是不是下游 MySQL 锁等待拖垮了连接池；第五步，先回滚或调高内存止损，确认 5xx 曲线归零再复盘补告警。底下这三条命令，在实验 20 Lab 1 里会反复练到形成肌肉记忆。",

  "slide-18":
    "我们来用六条主干把第 19 章的完整拼图收个口。第一，可观测性靠 Metrics、Logs、Traces 和 Events 四大信号织网协同，按“发现异常、锁定变化、定位慢环、看清细节”分工；第二，metrics-server 服务实时 top 和 HPA，Prometheus 加 kube-state-metrics 扛历史趋势和告警，生产双轨并行；第三，对外业务盯 RED、对内设施盯 USE，Alertmanager 必配 for 防抖、group_by 聚合和 inhibit_rules 抑制；第四，日志铁律是写 stdout 和 stderr，由 containerd v2.4.3 按 CRI 落盘并软链至 /var/log/containers，集中采集默认 DaemonSet 加低成本 Loki；第五，Events 只有约 1 小时 TTL 要趁热看，Audit Logs 专职安全合规取证；第六，用 OpenTelemetry Collector 解耦收口，打通 LGTM 一键关联下钻。\n\n课后大家记得把实验 07、实验 20 扎实过一遍，有条件再把实验 19 跑通。手握这双清晰的数据眼睛，下一章我们就正式挺进 CKA 权重最高的第 20 章，构建完整的五层排障决策树。",

  "slide-19":
    "收尾前，大家对照这 6 道思考题在心里做个快速检验。我挑两道面试和线上最值钱的题帮大家再强化一下记忆：第一，为什么绝对不能把 user_id 或动态 URL 塞进 Prometheus 标签？因为高基数会导致活跃时间序列指数级爆炸，分分钟把 Prometheus 内存打到 OOMKilled，让整个监控和告警系统失明；第二，为什么 Alertmanager 必须配置 inhibit_rules 和 group_by？因为一旦某台节点失联，没有抑制和分组，衍生出的几百条 Pod 告警会瞬间淹没真正根因，把值班员拖入告警风暴。\n\n剩下的四个问题，尤其是 kubectl logs --previous 的排障边界、containerd 的 stdout 落盘链路、Events 临时性以及 OTel 的零代码切后端架构，大家都对照底部 CKA 域 5 考点清单核对一遍。第 19 章就讲到这里，下一章我们迎来课程的压轴重头戏——第 20 章《故障排查与可靠性》。"
};
