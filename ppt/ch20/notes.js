"use strict";

module.exports = {
  "slide-01":
    "前面十五章，我们把架构、调度、网络、存储、安全、运维和可观测性全部拼齐了，今天进入全书真正的实战分水岭——第 16 章《故障排查与可靠性》。这一章对应 CKA 考试里权重最高的域 5，整整占到 30% 的分值。\n\n半夜三点手机响了，线上核心接口报 502、503，新手第一反应往往是手忙脚乱去重启或者删 Pod，结果把案发现场给抹掉了，故障还反复发作。今天这堂课，前半场我带大家练就老运维“先定界、再取证”的五层排障肌肉记忆，后半场我们把视野拔高到可靠性工程，看看怎么把零中断发布、优雅终止、PDB 和 SRE 错误预算前置到架构设计里。翻到下一页看学习目标。",

  "slide-02":
    "这 7 条学习目标刚好分成“治标快查”和“治本防错”两条主线。前四条解决“出事怎么在十分钟内精准定位”：掌握五层排障决策树、五大经典故障树、容器退出码规律以及 kubectl debug 临时容器；后三条解决“怎么让故障尽量少发生、发生了用户也无感”：把零中断滚动更新、优雅终止竞态、PDB 数学计算以及 SRE 的 SLO、Error Budget 和无指责复盘制度化。\n\n这些硬技能会全部在配套实验 10 里亲手落地，其中 Lab 1 到 4 练故障定位，Lab 5 实测可靠性三件套，还有三个进阶演练验证临时容器和节点失联自愈。我们先从第一模块排障方法论开始。",

  "slide-03":
    "我带过很多刚进一线团队的同学，发现初级运维和十年资深 SRE 之间最大的差距，其实不是谁背的参数更多，而是面对满屏告警时有没有“先建框架、再敲命令”的定力。新手排障经常花 80% 的时间在猜：“我觉得可能是内存不够，改大试试？”而老运维会把 80% 的精力花在“用最精准的一条命令，一口气证伪 90% 的可能性”。\n\n这就像急诊室看病，医生绝不会听病人喊一句头疼就直接推去开颅，一定先量体温血压、再做影像定界。这一节我们就先搭建脑子里的三件武器：五层决策树、证据链思维和三条保命铁律。下一页先看整章最核心的那张决策树。",

  "slide-04":
    "请大家把这张五层分层排障决策树直接刻进脑子里：L1 节点层、L2 Pod 层、L3 容器层、L4 网络层、L5 存储层。排障永远坚持“由外向内、逐层放行”，每一层都有非常明确的出口条件——只有节点全部 Ready 且没有 DiskPressure、MemoryPressure，才往下进 Pod 层；只有 Pod 已经是 Running 并且容器 READY 变成 1/1 了，才去重点怀疑 Service、DNS 或网关。任何一层判出异常，立刻停在这一层深挖，千万别节点都 NotReady 了还在那狂翻业务日志，纯属浪费黄金止损时间。\n\n另外重点看右边这块灰色兜底分支：如果连 kubectl get nodes 都直接报 connection refused 或超时，说明控制面 API Server 自身已经失联了！这时候所有 kubectl 命令全失效，必须立刻登主控节点，绕开 kubectl 直接用 crictl ps 和 crictl logs 查静态容器，核对 /etc/kubernetes/manifests 里的静态 Pod 清单、etcd 健康状态和证书是否过期。考场上养成先敲 get nodes 和 get pods -A 的习惯，三十秒内就能锁定层级。",

  "slide-05":
    "定好故障在哪一层之后，具体按什么顺序取证？这张图把第 15 章学的四大可观测性信号串成了闭环证据链：从告警或用户报错的现象出发，第一步先看 Events，弄清集群控制面对这个对象干了什么；第二步看 Logs，尤其是崩溃前的 --previous 日志，听听应用进程自己吐了什么堆栈；第三步用 kubectl top、Grafana 指标或 Tempo 火焰图做资源和链路佐证；最后定位唯一根因，做最小修复并验证恢复。\n\n下面这组命令，是我自己深夜处理 P0 和在考场倒计时里最爱用的“高压十分钟快速分诊包”。前 1 分钟先确认 kubectl config current-context 别敲错集群，再看节点健康；1 到 3 分钟用 field-selector 过滤掉 Running 和 Succeeded，一秒把全集群异常 Pod 拎出来，再按 restartCount 排序揪出那些表面 Running 实则高频抖动的隐蔽雷区，或者全量扫描空后端 EndpointSlice。真按这个节奏走，90% 的集群故障在 describe 的 Events 段和 logs --previous 两步之内就能抓出实锤线索。",

  "slide-06":
    "有了决策树和证据链，还必须用纪律管住自己发抖的双手。这三条铁律，几乎每一条都是线上惨痛事故换来的教训。第一条叫“报错即答案”：Kubernetes 绝大部分报错其实已经把根因明文写在了 Events 里，比如 manifest not found 直指镜像名或标签不存在，exceeded quota 直指命名空间配额打满，Insufficient memory 直指节点算力不够。完整逐字读完报错再动手，别靠直觉瞎猜。\n\n第二条叫“先恢复再排查”：线上核心业务大面积 502 时，第一优先级永远是止血，比如立刻 kubectl rollout undo 回滚、临时扩容或者隔离问题节点，同时把现场日志和配置导出来留底，绝不允许一边让线上用户持续报错，一边在生产环境慢慢做排查实验。第三条叫“一次只改一个变量”：改完立刻验证，如果你一口气同时改了镜像、探针、内存限额和环境变量，就算侥幸恢复了，你也永远不知道到底是谁修好的，下次照样踩坑。顺便再次提醒，见到 CrashLoopBackOff 千万别习惯性 delete pod，退避重启治不好配置错误，还会瞬间抹掉崩溃现场！",

  "slide-07":
    "方法论和纪律都扎牢了，接下来进入第二模块，也是 CKA 域 5 考题密度最高的核心实战区。我们会逐个拆解五大经典故障树、把 CrashLoopBackOff 的八个核心退出码彻底讲透、熟练运用 kubectl debug 三条官方路径和 crictl 替代老式 SSH，最后跑通网络层 502/503 二分法和节点存储底层排障。\n\n这一节几乎每一页都对应一道高频生产场景和考场真题模板，大家听的时候重点记“看到什么状态，条件反射敲哪第一条命令”，把排障速度直接拉满。我们先看五大经典故障全景图。",

  "slide-08":
    "这张全景图把日常 90% 的异常状态收拢进了五个标准桶里，大家对照状态一眼就能拿到起手命令。第一桶 Pending，含义是 API Server 接了单但调度器还没把它绑到节点上，第一命令 describe pod 看 FailedScheduling 括号里的精确排除计数，查是不是 CPU 内存不足、亲和或污点冲突、或者 PVC 没绑定；如果连 Pod 都没建出来，记住去 describe ReplicaSet，十有八九是撞了 ResourceQuota 配额或 PSA 安全准入。\n\n第二桶 ImagePullBackOff，说明已经落到节点了但拉镜像失败，依然第一命令 describe pod，精准看报错关键词：manifest not found 是镜像名或 tag 写错，unauthorized 是私有仓缺 imagePullSecrets，i/o timeout 是仓库网络不通，no matching manifest for linux/arm64 则是镜像和节点 CPU 架构不匹配。第三桶 CrashLoopBackOff 直接奔向 logs --previous 抓崩溃前日志；第四桶 Service 不通别急着查网关，第一命令先查 get endpointslice；第五桶 Node NotReady 先看 describe node 的 Conditions 和事件。记住这个五桶映射，考场至少省一半时间。",

  "slide-09":
    "五大故障里，新手最容易发懵的就是 CrashLoopBackOff——容器起来就挂，kubelet 按 10 秒、20 秒、40 秒一直到上限 300 秒做指数退避重启。记住“三看”套路：一看 kubectl logs --previous 抓崩溃前输出，如果啥都没有多半是刚启动就退了或被内核秒杀；二看 describe pod 里 Last State 的 Reason 和 Exit Code；三看 command、args 和 ConfigMap、Secret 注入。\n\n读退出码有个特别好用的 Linux 规律，叫“128 加信号编号”。退出码 0 是正常退出，听起来奇怪，但经常发生在一把跑完就结束的脚本误塞进了 Deployment 默认的 restartPolicy Always 里，换 Job 或 CronJob 就好；1 是通用应用异常，直接翻堆栈查配置或数据库连不上；2 是 Shell 命令语法错；126 是挂载的入口脚本缺执行权限 +x 或者混进了 Windows CRLF 换行符；127 极高频，往往是在 alpine、busybox 这类精简镜像里写了 /bin/bash 但镜像里根本没有 bash，改成 /bin/sh 立马好。\n\n重点盯紧 137、139 和 143：137 等于 128 加 9，即 SIGKILL 强杀，线上十有八九是超内存 limits 被内核 OOMKilled，或是优雅终止超时被强杀；139 是 128 加 11 即 SIGSEGV 段错误，常见于本地库内存越界或 ARM/AMD64 架构不兼容；143 是 128 加 15 即 SIGTERM 优雅终止，要去 Events 里核对是不是正常滚动更新，或者被写太狠的 livenessProbe 连续误杀重启了。",

  "slide-10":
    "很多同学排障习惯敲 kubectl exec -it 进容器里 curl 一下，顺便提醒一句，在 Kubernetes v1.38 里 exec 必须写双横杠 -- 分隔命令。但到了现代生产环境，你会发现越来越行不通：第一，为了缩减安全攻击面，生产容器普遍用 distroless 或 scratch 极简镜像，里面既没 curl、dig，连 /bin/sh 都没有；第二，安全合规通常严禁开发随意 SSH 登录宿主机。怎么办？官方给了一把全走 API Server 鉴权且全程留审计日志的瑞士军刀——kubectl debug。\n\n它有三条路径各司其职：路径一临时容器，用 --image=nicolaka/netshoot 和 --target 指定目标容器，不重启原 Pod 就能直接共享它的网络和 PID 命名空间，抓包、nslookup、ss 全套工具随便用；注意临时容器挂上去后无法单独删除，会随原 Pod 销毁，所以线上做完 tcpdump 抓包记得及时退出进程防占 CPU。路径二副本调试，当原 Pod 已经 CrashLoop 进不去，或者你不敢碰线上活体容器时，加 --copy-to 复制一份改用 busybox 或覆盖 command 慢慢查。路径三节点调试，kubectl debug node 加节点名，挂载宿主机根分区到 /host，进去 chroot /host 就能查 systemd 和磁盘，彻底替代随意 SSH，排完记得清理生成的调试 Pod。\n\n最后补齐底层边界：万一控制面 API Server 彻底失联，kubectl debug 也会失效，此时必须直接上节点用遵循 CRI 标准的 crictl ps -a 和 crictl logs 查 containerd 容器，千万别再敲早就被移除的 docker 命令，同时记住 crictl 只用来只读排查，别绕过 kubelet 手动启停容器。",

  "slide-11":
    "当节点、Pod、容器全绿，用户访问 Service 或七层网关却依然返回 502、503 或超时，怎么查最快？老运维绝不从头猜到尾，而是直接上“二分法切割嫌疑”。第一步先敲 kubectl get endpointslice -l kubernetes.io/service-name 查这个 Service 背后到底有没有 Ready 的后端 IP。如果列表是空的，90% 是 Service 的 selector 标签拼错了，像实验 10 Lab 4 专门埋的经典坑 app=Web 写成了 app=web，或者后端 Pod 的 readinessProbe 没通过被控制面自动摘除了。\n\n如果 EndpointSlice 里有 IP，立刻进第二步：找个同集群测试 Pod 或临时容器，直接 curl 那个 Pod IP 加 targetPort！只要直连 Pod IP 返回 200，应用代码本身就彻底洗脱嫌疑了，问题必然落在后面三个转发环节里；如果直连都不通，重点查应用是不是只绑定监听了 127.0.0.1 没监听 0.0.0.0，或者 Service 的 targetPort 跟容器实际监听端口对不上。\n\n直连通了就顺着往外走：第三步验 ClusterIP 和 CoreDNS 的 nslookup，注意跨命名空间要写全 FQDN，还要查 Egress NetworkPolicy 有没有漏放 53/UDP 端口；第四步用 describe gateway 和 httproute 检查七层网关的 Accepted 和 ResolvedRefs 是不是全为 True、TLS Secret 和跨命名空间 ReferenceGrant 对不对；第五步再核对 NetworkPolicy 里短横杠引起的 AND 与 OR 语义，以及节点上的 kube-proxy 和 calico-node 日志。",

  "slide-12":
    "再来看最底层也最硬核的两块排障：节点 NotReady 和存储挂载异常。看到节点变成 NotReady，先敲 describe node 盯紧五大 Conditions：Ready、MemoryPressure、DiskPressure、PIDPressure 和 NetworkUnavailable；然后排查宿主机上的 kubelet 状态和 journalctl 日志、containerd 是否挂死以及 SystemdCgroup 配置是不是和 kubelet 对齐、最后查 df -h 和 df -i 磁盘与 inode。\n\n分享一个非常经典的真实生产微案例：某夜间批处理任务把没做轮转的 DEBUG 日志狂写进了没设 sizeLimit 的 emptyDir，把 worker-03 根分区直接撑爆到 85% 以上，触发了 kubelet 的 nodefs 可用空间低于 15% 的驱逐阈值。节点瞬间标出 DiskPressure，按 QoS 等级先杀 BestEffort 再杀 Burstable，连累同一台机器上二十多个无关业务 Pod 成批变成 Evicted！临时止血是清大日志并用 crictl rmi --prune 清无用镜像，根治则是日志改走 stdout 并给 emptyDir 配好 sizeLimit。另外记住一个关键时间窗口：kubelet 断联 40 秒后节点标为 NotReady，但控制面默认会再等 300 秒驱逐容忍期才在其他节点重建 Pod，防止短暂网络抖动引发雪崩迁移。\n\n右边看存储层，PVC 卡在 Pending 重点核对容量、访问模式和 StorageClass 名称；如果 Pod 报 FailedMount 且出现 Multi-Attach error，通常是 RWO 单节点读写云盘还挂在刚宕机的旧节点上没释放，新节点抢挂撞车了。底部再次强调，一旦 kubectl 彻底连不上，直接上控制面节点查 crictl、manifests 清单、etcd 和 kubeadm certs check-expiration。",

  "slide-13":
    "这一页把我们刚才拆解的 12 类最高频故障浓缩成了一张随身速查图谱，把“故障现象、第一条命令、最常见根因、修复方向”对齐成四列。无论是考场倒计时还是深夜值班，目标就是练到看见左侧第一列的报错词，手指直接条件反射敲出第二列命令。\n\n这里特别帮大家补两个最容易在实战和考场里让人卡壳的隐藏场景。第一是配额超限 exceeded quota：很多同学应用部署完敲 kubectl get pods 一片空白，既没有 Pending 也没有报错，傻眼了半天——其实 Pod 压根就没被准入创建出来，得去 describe ReplicaSet 或者敲 kubectl get resourcequota 才能看到真实报错！第二是 RBAC 拒绝 Forbidden：别凭感觉乱改权限，直接用 kubectl auth can-i 配合 --as 模拟对应账号精准复现，尤其留意是不是把核心资源组的 apiGroups 误写成了字符串 core，正确写法应该是空字符串。",

  "slide-14":
    "到这里，排障方法论和五大故障树全部打通。从这一页开始，我们把角色从“救火队长”升级为“可靠性架构师”——出事能快速救回来只算及格，真正的高手要通过系统设计让故障尽量少发生，就算发生了用户也完全感知不到。\n\n大家可以先琢磨一个很多团队都遇到过的真实怪现象：核心服务明明跑了 4 个副本，也配了滚动更新，为什么每次白天发版或者节点维护，监控里依然总会偶发那么几笔 502 报错？带着这个疑问，我们翻到下一页把发布和下线的时序彻底拆开。",

  "slide-15":
    "先看上半区的发布可靠性。Deployment 默认 25%/25% 的滚动更新允许短暂减容，核心服务必须改为 maxUnavailable 等于 0、maxSurge 等于 1，确保先拉起新副本再停旧副本。但有两个硬前提：集群须留有容纳多出副本的余量，且必配真实有效的 readinessProbe——没就绪探针就是“盲更新”，新容器连数据库还没连上就切流量、干掉旧副本照样中断。\n\n再解开下半区“发版偶发 502”的谜底！Pod 标记 Terminating 时，Kubernetes 异步并行跑两条线：分支 A 通知 EndpointSlice 移除该 Pod IP，各节点 kube-proxy 或 Envoy 刷新规则通常要 1 到 5 秒；分支 B 由 kubelet 立刻停容器。如果没配 preStop，进程收到 SIGTERM 秒退，分支 A 尚未摘完的新请求就会直接撞上 502。\n\n所以 preStop sleep 5 到 10 秒绝不是玄学，是用阻塞时间盖住规则同步延迟，等流量摘干净再发 SIGTERM 排空在途请求！切记 preStop 耗时计入 terminationGracePeriodSeconds 总预算：preStop 睡 10 秒、排空长连接要 35 秒，总宽限期就至少设到 60 秒，否则超时会被 SIGKILL 强杀并报退出码 137。",

  "slide-16":
    "发版和下线都稳住了，接下来看运维节点升级或自动缩容时怎么护住业务底线——PodDisruptionBudget 也就是 PDB。它的核心公式就这一句：允许驱逐数 ALLOWED DISRUPTIONS 等于当前健康可用副本数减去期望最少可用副本数。写百分比时特别容易踩坑，记住 Kubernetes 的向上取整规则：比如 4 个副本配 minAvailable 70%，4 乘 0.7 是 2.8，向上取整必须保住 3 个健康副本，所以允许驱逐 1 个；5 个副本配 maxUnavailable 25%，5 乘 0.25 是 1.25 向上取整为 2，最多允许同时下线 2 个，至少留 3 个健康副本。\n\n看表格第一行再次敲响警钟：单副本服务如果误配了 minAvailable 等于 1，允许驱逐数永远是 0，直接把 kubectl drain 和节点升级彻底锁死！所以日常生产里我更推荐大家直接写整数形式的 maxUnavailable 等于 1，语义直观不容易算错，而且维护窗口前一定敲一遍 kubectl get pdb -A 核对实时状态。\n\n最后划清一个 CKA 必考、面试也极其爱问的概念边界：PDB 只在走 Eviction API 的“自愿中断”时起作用，比如节点 drain、集群升级和节点缩容；面对宿主机物理断电、内核崩溃或者容器 OOMKilled 这类“非自愿中断”，PDB 根本管不着！扛住非自愿中断靠的是多副本、配合 topologySpreadConstraints 跨节点跨可用区打散以及控制器的自动重建。",

  "slide-17":
    "滚动更新 0/1、优雅终止 preStop、PDB 保护三件套都配齐了，怎么确认它们真能在关键时刻顶用，而不是写在 YAML 里的心理安慰？答案就是混沌工程的核心思想：故障早晚会来，与其让它在半夜三点没人清醒的时候突袭，不如我们在白天全员在岗、监控大屏开着的时候，受控地让它演练一次。\n\n做主动演练完全不需要一上来就上复杂的混沌平台，这三步最小实践用原生命令就能落地：第一是杀 Pod 演练，直接 delete 一个副本同时盯紧压测日志和 get pods -w，验证 ReplicaSet 秒级补齐期间用户请求是不是零报错；第二是节点失联演练，对应实验 10 Lab 7，手动停掉某台 Worker 的 kubelet，亲眼验证 40 秒标出 NotReady、熬过 300 秒驱逐容忍期后 Pod 在健康节点重建的全过程，评估这个时效能不能满足业务 RTO；第三是探针失效演练，对应实验 10 Lab 8，故意改坏某个副本的 readiness 路径，验证 EndpointSlice 是不是秒级摘除、线上流量是不是零 502。只有真演练过，你才敢拍胸脯说这套高可用是真的。",

  "slide-18":
    "技术护栏搭好了，但研发喊快发版、运维求稳定，这笔账怎么算？Google SRE 把可靠性彻底量化：SLI 是客观事实指标，SLO 是团队内部目标，SLA 是对外赔付合同（比 SLO 留一层缓冲），而 100% 减 SLO 就是 Error Budget 错误预算。看表格对“几个 9”建立敬畏：从 3 个 9 到 4 个 9，月预算从 43.2 分钟骤降到 4.3 分钟，成本却指数暴涨，电商核心服务常选 99.95% 对应 21.6 分钟。预算充足大胆发，烧干就冻结非紧急发版全员修稳定性，再配多窗口 Burn Rate 告警——1 小时烧 2% 且近 5 分钟持续立刻 P0 叫醒，3 天烧 10% 白天建单处理。\n\n最后拆一个真实复盘案例：某年 11 月 order-api 发 v2.8.0 时突发 14 分钟 18.4% 的 502，烧掉当月 65% 预算。团队没追责个人，72 小时内用 5 Whys 查透根因：缺 preStop 与 startupProbe 引发首批 502，新版本本地缓存无上限致 2 副本 OOMKilled 退出码 137 触发雪崩，根源是 Staging 压测流量不足且缺 CI 准入校验与 Envoy Gateway 金丝雀灰度。最终沉淀出带唯一 Owner 和 Deadline 的系统护栏——对事不对人，事故才不会二次重演。",

  "slide-19":
    "理论已经全部打通，这一页帮大家梳理配套实验 10 的实战通关路线。Lab 1 到 Lab 4 专练“出事怎么快查”：Lab 1 把 describe、logs --previous 和 get events 这三板斧练熟；Lab 2 动手拆解镜像拉取失败和 127、137 退出码；Lab 3 亲手进节点把挂掉的 kubelet 修活恢复 NotReady；Lab 4 跑通经典的 Service selector 拼错导致 EndpointSlice 为空、触发 503 的二分排障闭环。\n\nLab 5 则是“怎么让故障少发生”的压轴演练，大家会用持续请求压测亲眼对比有没有 preStop sleep 时的 502 差异，再把 0/1 滚动更新和 PDB 保护全部验证一遍；有余力的同学顺手把 Lab 6 的 kubectl debug 临时容器、Lab 7 的节点失联和 Lab 8 的探针摘流也过一遍。做实验时有个小窍门：先别急着翻手册答案，自己按五层决策树盲排五分钟，真卡住了再对照看，这样考场和线上都能条件反射一次命中。",

  "slide-20":
    "我们来把第 16 章这张庞大的实战网络收个口。排障半场记住四件事：五层决策树由外向内逐层放行加控制面 crictl 兜底、沿事件到日志到指标追踪的证据链取证并严守三条纪律、把五大经典故障和 127/137/143 退出码刻成条件反射、用 kubectl debug 三条路径零侵入排障。可靠性半场记住两件事：用 0/1 滚动更新配就绪探针、preStop 消除摘流量竞态和 PDB 护住自愿中断，再靠 SLO 错误预算、Burn Rate 多窗口告警和 72 小时无指责复盘把稳定性沉淀为团队文化。\n\n再次敲黑板三个最高频丢分坑：忘加 --previous 看崩溃前日志、混淆 PDB 自愿与非自愿边界、忽视优雅终止异步摘流量竞态。练透这一章，你就稳稳拿下了 CKA 占比 30% 的第一重镇，也为后面的综合实战打下了最硬的底子。",

  "slide-21":
    "最后用这 6 道思考题做一次当堂随堂快检，大家在心里对一遍答案。重点核对几道最容易出计算和机制失误的题：第 2 题，退出码 127 是镜像缺命令，137 是 SIGKILL 常见于超内存 OOMKilled，143 是 SIGTERM 优雅终止或 liveness 误杀，起手看 logs --previous 和 describe 的 Last State；第 3 题，面对没有 sh 的 Distroless 镜像，用 kubectl debug 挂 nicolaka/netshoot 临时容器并加 --target 共享进程和网络命名空间。\n\n第 5 题算一笔账：4 个副本配 minAvailable 70%，向上取整必须保住 3 个，所以允许驱逐数是 1；而且宿主机物理断电属于非自愿中断，完全不受 PDB 保护，得靠多副本和跨 AZ 打散兜底。第 6 题，99.95% 的月度 Error Budget 是 21.6 分钟，预算耗尽时团队应该立刻冻结非紧急新功能发布，全员聚焦稳定性修复。第 16 章到此全部结束，请大家结合实验 10 动手巩固，下一章我们进入应用交付与声明式配置管理——Helm v4、Kustomize 与 GitOps。"
};
