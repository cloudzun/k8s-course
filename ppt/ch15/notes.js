"use strict";

module.exports = {
  "slide-01":
    "【讲解要点】开篇点出本章高权重地位：可观测性是排障的“眼睛”，直接支撑占比高达 30% 的 CKA 域 5（故障排查）。云原生动态调度下，Pod 随时漂移销毁，传统“登机器 tail 日志”彻底失效，本章系统搭建四大信号、Prometheus 与 RED/USE、stdout 日志与 Loki、以及 OpenTelemetry + LGTM 现代统一栈。\n【互动/举例】可以抛个共鸣场景：凌晨两点收到告警，但那个崩溃的 Pod 已经被重建或漂到别的节点了，你去哪找案发现场？这就是可观测性要解决的问题。\n【建议时长】1.5 分钟｜过渡：先看本章 7 条学习目标，明确今天要掌握的完整数据闭环。",

  "slide-02":
    "【讲解要点】把 7 条目标归为“三根支柱 + 一个事件面 + 一套统一栈”：先分清四大信号的职责，再深挖 Metrics（metrics-server vs Prometheus、PromQL、RED/USE 与告警收敛）、Logs（stdout 铁律与 Loki）和 Events/Audit，最后用 OpenTelemetry + LGTM 把所有信号串成一键下钻闭环。\n【实验衔接】本章涵盖实验 05（metrics-server 与 top）、实验 10（排障取证）以及进阶实战实验 14（生产可观测性 Prometheus/Loki/Grafana 落地）。\n【建议时长】1 分钟｜过渡：进入第一小节，先从全局视角认清可观测性的四大信号。",

  "slide-03":
    "【讲解要点】帮学员建立“按问题选信号”的条件反射，而不是出事时把所有面板瞎点一遍：Metrics 回答“有没有异常”，Logs 回答“代码具体报错说了啥”，Traces 回答“请求跨微服务慢在哪一环”，Events 则是 Kubernetes 独有的第四信号，回答“刚才集群对象发生了什么状态变化”。\n【互动/举例】类比医院看病：Metrics 是体温心率监护仪，Events 是护士刚记录的用药变更单，Traces 是全身血管造影定位堵点，Logs 则是详细化验单。\n【建议时长】1.5 分钟｜过渡：用一张全景架构图，把四大信号的产生源头、存储后端和下钻闭环连起来。",

  "slide-04":
    "【讲解要点】自上而下带学员读图：最顶层区分三个数据源——业务容器吐出 stdout、/metrics 和 OTLP Trace，节点侧 kubelet 与运行时产出宿主指标和容器日志，控制面产生 Event 和 Audit；中间层由 Prometheus、Loki、Tempo 和 API Server 各司其职；最底层靠统一标签（namespace、pod、traceID）在 Grafana 中实现从告警到慢跨度再到报错堆栈的一键跳转。\n【避坑/CKA 提示】记住排障黄金顺序口诀：Metrics 发现异常 → Events 锁定对象变化 → Traces 找慢跨度 → Logs 看代码细节，不要一上来就盲翻海量日志。\n【建议时长】2.5 分钟｜过渡：先深挖第一个信号——指标（Metrics）体系与告警防疲劳设计。",

  "slide-05":
    "【讲解要点】预告本节四个递进模块：先划清 metrics-server 与 Prometheus 的边界，再拆解 Prometheus 拉模式生态，接着拿下 PromQL 常用公式与高基数大坑，最后掌握 RED/USE 黄金指标与 Alertmanager 收敛设计。\n【互动/举例】先问一句探探底：大家装完 metrics-server 能敲 kubectl top 了，为什么生产还要费劲装一套 Prometheus？带着这个问题看下一页。\n【建议时长】1 分钟｜过渡：用对比表把 metrics-server 和 Prometheus 的职责边界彻底切开。",

  "slide-06":
    "【讲解要点】讲透两者的核心定位差异：metrics-server 是面向控制面内部消费的轻量内存快照，只存当前 CPU/内存供 kubectl top 和 HPA 扩缩容，不落盘也没历史趋势和告警；生产级监控必须上 Prometheus，才能留存数周至数月时序数据、跑 PromQL 聚合、对接 Alertmanager 告警。\n【避坑/CKA 提示】CKA 考场常用 kubectl top pod -A --sort-by=memory 快速抓内存大户；此外务必分清 kube-state-metrics 的角色——它不采 CPU/内存，而是专门把 Deployment 副本差、Pod Pending/CrashLoop 等对象元数据转成 Prometheus 指标。\n【建议时长】2.5 分钟｜过渡：看完整 Prometheus 生态如何把四类指标源统一收编。",

  "slide-07":
    "【讲解要点】按图从左到右讲清 Pull 拉模式的工作流：cAdvisor（内置在 kubelet）采容器资源，node-exporter 采宿主机磁盘/负载/网卡，kube-state-metrics 采 K8s 对象状态，业务 Pod 通过 /metrics 暴露业务 RED 指标；Prometheus 借 ServiceMonitor 自动发现并定时抓取入 TSDB，再由规则触发 Alertmanager 路由，Grafana 读 PromQL 画大盘。\n【实验衔接】实验 14 实战中推荐直接通过 Helm 部署 kube-prometheus-stack，一套 Chart 就能把图上全部组件和默认告警规则一次拉起。\n【建议时长】2.5 分钟｜过渡：指标采进来了，日常最常用的三条 PromQL 怎么写，又有哪些内存杀手坑？",

  "slide-08":
    "【讲解要点】逐条点破三条高频 PromQL 的底层逻辑：CPU 利用率用 100 减去 idle 占比，且 Counter 计数器必须包 rate() 算每秒速率；5xx 错误率是经典分子分母相除；P99 延迟靠 histogram_quantile 配合 _bucket 分桶和 by (le) 聚合。右侧顺带讲清 Prometheus Operator 的声明式好处——业务只需提交 ServiceMonitor，无需改主配置文件。\n【避坑/CKA 提示】生产头号内存杀手是“高基数陷阱”：每新增一个唯一标签组合就新增一条时间序列，把 user_id、order_id 或带路径参数的动态 URL 塞进标签，几分钟就能把 Prometheus 打到 OOM。\n【建议时长】3 分钟｜过渡：会查指标后，生产该盯哪些核心指标、怎么设计告警才不会半夜被几百条消息轰炸？",

  "slide-09":
    "【讲解要点】用“对外看客户、对内看机器”讲透 RED 与 USE 两套方法论的互补：微服务与网关盯 Rate/Errors/Duration，节点、磁盘与 etcd 盯 Utilization/Saturation/Errors。右侧四条 Alertmanager 收敛是防告警疲劳的命门：for 防瞬时毛刺、group_by 合并同类项、inhibit_rules 用根因（如 NodeNotReady）抑制衍生 Pod 噪音、分级路由决定发群还是打电话。\n【互动/举例】重点讲透底部微案例：一台节点闪断瞬间炸出 300 条 Pod 告警，值班人根本看不过来；配上抑制规则加 runbook_url 后，只收到 1 条精准的节点故障通知并直达处置手册。\n【建议时长】3 分钟｜过渡：指标告诉你“出事了”，但要知道“代码到底报了什么错”，就得看第二个信号——日志。",

  "slide-10":
    "【讲解要点】开启日志模块：在 Kubernetes 里，日志不是随便写进容器本地某个 /var/log/app.log 就完事了。本节重点讲清 kubectl logs 排障命令、为什么 stdout/stderr 是唯一铁律、DaemonSet 与 Sidecar 两种采集模式，以及 Loki 与 ES 的成本取舍。\n【避坑/CKA 提示】CKA 域 5 排障几乎必用 kubectl logs，尤其要牢记 --previous 与 -c 参数的组合用法。\n【建议时长】1 分钟｜过渡：先拿下日常最高频的 kubectl logs 参数与 stdout 底层落盘链路。",

  "slide-11":
    "【讲解要点】先划重点讲透 --previous：容器 CrashLoopBackOff 重建后，直接敲 kubectl logs 看到的是刚启动的新实例（常常一片空白），必须加 --previous 才能抓到上一次崩溃临终前的堆栈！下半部分讲清容器日志底层路径——不要被老教材误导，现代 containerd 2.4.3 运行时捕获 stdout/stderr 后按 CRI 格式落盘在 /var/log/pods，并统一软链到 /var/log/containers，由 kubelet 自动轮转，彻底免去镜像内折腾 logrotate。\n【避坑/CKA 提示】切记 Pod 一旦被删，节点本地日志随之清空，所以生产必须集中采集；且应用应输出 JSON 结构化日志（带 trace_id），严禁把密码或 Token 打进日志。\n【建议时长】2.5 分钟｜过渡：既然 Pod 删除本地日志就丢，生产如何把所有节点的日志集中收拢并低成本存储？",

  "slide-12":
    "【讲解要点】对比两种采集模式：主流是每节点跑一个 DaemonSet（如 OTel Collector / Fluent Bit），直接读宿主机 /var/log/containers（实际指向 containerd 2.4.3 的 /var/log/pods CRI 日志），对业务零侵入、开销极低；Sidecar 只留给“源码改不动、死活只写本地文件”的老遗留应用，通过共享 emptyDir 读文件转发。下方对比 Loki 与 ES：Loki 只索引低基数标签、正文压缩存对象存储，省 5–10 倍成本，与 Grafana 生态天然融为一体。\n【实验衔接】实验 14 会实战 Loki + LogQL 查询，带大家体验先按 namespace/app 标签缩小范围，再用 | json 解析字段过滤 500 报错并提取 trace_id。\n【建议时长】2.5 分钟｜过渡：指标与日志齐备，下面进入第四小节，把事件、审计和 OpenTelemetry 统一落地栈拼成完整闭环。",

  "slide-13":
    "【讲解要点】承上启下预告收官模块：先辨析排障最顺手的 Events 与合规刚需的 Audit Logs，再亮相 CNCF 事实标准 OpenTelemetry + LGTM 统一架构，深挖分布式追踪的尾部采样与三段式 Pipeline，最后用一个真实的 502 故障把四大信号全链路串起来演练。\n【互动/举例】可以提前埋个问题：很多公司早期接了 Jaeger 和 ES，后来想换 Tempo 和 Loki 却发现几百个微服务都要改代码重发版——怎么解耦？等下看 OTel 怎么一招化解。\n【建议时长】1 分钟｜过渡：先分清一对初学者极易混为一谈的概念——Events 和 Audit Logs。",

  "slide-14":
    "【讲解要点】抓住页尾一句话彻底区分两者：Events 是“集群对象发生了什么”（调度失败、拉镜、探针 Unhealthy、OOMKilled），属于状态变化流水账，默认只在 etcd 保留约 1 小时就会自动回收，所以排障务必“趁热看”或用 Event Exporter 持久化；Audit Logs 则是第 13 章讲过的 API Server 请求全留痕，回答“谁在何时删了生产 Secret”，默认关闭、用于安全溯源与合规取证。\n【避坑/CKA 提示】CKA 排障神器：kubectl get events -A --sort-by=.lastTimestamp 快速扫全集群最新异常，配 --field-selector type=Warning 一眼过滤出红色告警事件。\n【建议时长】2 分钟｜过渡：下面看现代云原生团队如何用 OpenTelemetry 把指标、日志、追踪彻底统一解耦。",

  "slide-15":
    "【讲解要点】顺着架构图讲清 OpenTelemetry（OTel）的战略价值：左侧业务 Pod 只需接入一次 OTel SDK，透传 W3C traceparent 并统一吐出 OTLP 协议给中间的 OTel Collector；右侧无论后端从 ES 换到 Loki，还是从 Jaeger 换到 Tempo，只需改 Collector 的 Exporter 配置，几百个微服务业务代码零改动！最底部的 Grafana 借助同一 traceID 实现 PromQL Exemplar → Tempo 瀑布图 → Loki 报错日志无缝跳转。\n【实验衔接】实验 14 进阶部分将带大家观察 Prometheus、Loki 与 Grafana 的联动看板，体会统一标签体系带来的下钻效率。\n【建议时长】3 分钟｜过渡：放大看最右侧的分布式追踪瀑布图，以及 OTel Collector 极简三段式配置怎么写。",

  "slide-16":
    "【讲解要点】先带学员读上面的 Trace 瀑布图：一次用户下单总耗时 120ms，Gateway 只占 5ms，stock-api 40ms 正常，一眼锁定 MySQL 慢查询吃掉了 95ms（占比 79%）——这就是追踪“定慢环”的威力。重点解释尾部采样（Tail Sampling）的精妙：等整条请求跑完再决定留不留，正常请求只留 1% 省钱，报错和超长慢请求 100% 保留不漏案发现场。下方点明 Collector 的 receivers→processors→exporters 三段式，其中 k8sattributes 自动注入 Pod/Node 元数据，memory_limiter 防 Collector 自身 OOM。\n【避坑/CKA 提示】配置 OTel Collector 时务必把 memory_limiter 放在 processors 链最前面，配合 batch 批量压缩发送，能大幅降低采集网关的 CPU 与网络抖动。\n【建议时长】3 分钟｜过渡：理论全通了，下面用一个“订单 API 突发 502”的完整实战走查，把四大信号串联落地。",

  "slide-17":
    "【讲解要点】按 5 步实战走查带学员沉浸演练：先由 Metrics 5xx 飙升拉响 P0 告警；接着看 Events 发现 Unhealthy 与 BackOff 迅速锁定异常 Pod；再查 Logs --previous 或 LogQL 抓到 OutOfMemory 报错，同时用 Trace 核实慢跨度并用 kubectl top 佐证内存逼近 limit；最后调大 limits 并观察 5xx 归零闭环。下方三条命令正是下一章“排障三板斧”的预热。\n【实验衔接】这三条命令行取证（describe / logs --previous / top --containers）在实验 10 Lab 1 与实验 14 都会高频反复用到，要求做到闭眼敲出。\n【建议时长】2.5 分钟｜过渡：进入本章小结，把可观测性六大核心拼图再复盘一遍。",

  "slide-18":
    "【讲解要点】顺着六条主干收口：四大信号精准分工、metrics-server 与 Prometheus 职责边界、RED/USE 与 Alertmanager 防疲劳三板斧、stdout 唯一标准加 DaemonSet + Loki、Events 1h TTL 与 Audit 边界、以及 OTel Collector + LGTM 统一关联闭环。自然引出第 16 章：手握这双“数据眼睛”，下一章就能构建五层故障排查决策树。\n【实验衔接】课后推荐按需完成实验 14（生产可观测性），亲手在 Grafana 中配置 PromQL/LogQL 面板与告警规则，打通从采集到可视化的最后一公里。\n【建议时长】1.5 分钟｜过渡：最后用 6 道思考题与 CKA 考点清单检验学习效果。",

  "slide-19":
    "【讲解要点】当堂抽查两道高频面试与生产必答题：一是“为什么绝不能把 user_id 或动态 URL 放进 Prometheus 标签”，二是“为什么 Alertmanager 必须配 inhibit_rules 和 group_by”。引导学员对照底部 CKA 域 5（30% 最高权重）考点，把 kubectl logs --previous、stdout 链路、get events 和 top 彻底踩实。\n【实验衔接】完成实验 14 或复习完实验 05/10 的排障命令后，我们正式迎接课程压轴重头戏——第 16 章《故障排查与可靠性》。\n【建议时长】2 分钟｜过渡：本章完结，下一章进入第 16 章《故障排查与可靠性》。",
};
