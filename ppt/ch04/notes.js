"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到第 4 章，Pod 与容器！上一章我们已经亲手把三节点 Kubernetes v1.38.0 集群搭了起来，从今天开始，我们正式跨过基础设施阶段，进入“在集群上跑应用”的第一课。\n\nPod 是整个 Kubernetes 世界最核心的原子模型，后面要学的控制器、调度、弹性伸缩、配置和存储全都是围着它转的。而且咱们这版课程全面对齐了 v1.38 的最新生产能力，不仅讲透传统机制，还会重点攻克两个彻底改变多容器编排的 GA 重磅特性——原生 Sidecar 和 Pod 级 resources。本章配套实验 02 一共设计了 13 个 Lab，我们马上开讲。",

  "slide-02":
    "在钻进配置细节之前，我们先借屏幕上这九个学习目标，把第 4 章的完整脉络立起来。\n\n前两条解决架构认知：为什么 Kubernetes 不直接调度单个容器，非要包一层 Pod，以及多容器协作的 Sidecar、Adapter、Ambassador 三种经典模式。第三、四条打通容器配置基本功，包括镜像拉取策略由 tag 决定的隐藏规则，以及 command 和 args 怎么覆盖 Dockerfile。第五条是本章重头戏，我会把普通 Init 容器和原生 Sidecar 放一起彻底讲透。\n\n第六、七条直击线上稳定性命脉，拆解三种探针如何分工、如何用 preStop 破解零停机发布 502 竞态。最后两条吃透资源治理、v1.38 刚刚 GA 的 Pod 级共享预算、Downward API，再把 Pod 从提交到消亡的完整状态机走一遍。学完这套框架，你做实验 02 的 13 个 Lab 会顺畅得多。下面直接进入 4.1 节。",

  "slide-03":
    "进入 4.1 节，我们先回答一个面试里问了十年、但很多工程师依然答不到点子上的经典问题：Docker 的最小运行单元是容器，为什么到了 Kubernetes，最小调度单元偏偏变成了 Pod？\n\n答案其实不在抽象概念里，而在真实生产的多进程强耦合需求里。很多辅助进程必须和主业务同生共死、共享本地回环网络和磁盘目录，拆到两台机器上根本玩不转。接下来翻到下一页，我们从 Linux 内核命名空间的底层把 Pod 剖开，看看它到底是怎么捏成一台“逻辑主机”的。",

  "slide-04":
    "你可以把 Pod 理解成一台“轻量级逻辑主机”。看看左边的三个典型场景：主应用把日志写到本地磁盘，日志采集器必须跟它在同一台机器才能读到文件；Web 服务旁边挂一个 Envoy 流量代理，必须同机才能用 localhost 拦截出入站流量；还有应用旁边配个证书热刷新器，定期往共享内存目录里写最新密钥。\n\n如果把它们拆成两个独立 Pod，调度器极有可能把它们打散到 node2 和 node3 两台物理机上，瞬间就断了联系。那 Kubernetes 在底层是怎么把几个容器捏成一台逻辑主机的呢？秘密就在上一章让大家死记的那个 pause 沙箱容器！\n\n每个 Pod 启动时，kubelet 会先拉起一个极简的 pause 容器，牢牢占住 Network、UTS 和 IPC 三个 Linux 命名空间。随后所有业务容器都加入这个沙箱：于是大家共享同一个 Pod IP 和端口空间，内部直接用 localhost 互访，当然这也意味着同一 Pod 内两个容器绝不能监听同一个端口；大家共享主机名、共享 /dev/shm 内存和 Pod 级存储卷，生命周期同生共死。同时，Mount 根文件系统和 PID 进程空间默认保持隔离，除非你排障时显式开启 shareProcessNamespace: true。记住一条极重要的底层推论：因为 Pod IP 握在 pause 沙箱手里，只要沙箱不死，主容器崩溃重启十次，Pod IP 都纹丝不动；可一旦删掉整个 Pod，沙箱销毁，里面所有容器一并消亡。",

  "slide-05":
    "既然一个 Pod 可以塞多个容器，那是不是把前端、后端、MySQL 全塞进一个 Pod 省事呢？千万别这么干！那样既没法独立扩缩容，挂一个还容易互相牵连。绝大多数场景下，一个 Pod 只放一个容器才是最优解。\n\n只有当辅助进程必须和主容器共享本地网络或磁盘、且严格同生命周期时，我们才按这三种经典模式拆分多容器。第一种叫 Sidecar 边车模式，像摩托车旁边的挎斗一样增强主容器而不侵入业务代码，比如用 Fluent Bit 或 Filebeat 采集主容器写进共享卷的日志，或者挂 Envoy 做服务网格代理。第二种叫 Adapter 适配器模式，把主容器五花八门的异构输出标准化，比如把老系统的私有文本日志转成平台统一的 JSON，或者把业务内部状态转成 Prometheus 指标暴露出去。第三种叫 Ambassador 大使模式，充当主容器访问外部世界的本地代理，比如挂一个 Cloud SQL Proxy 或 PgBouncer 连接池，主应用只管连 localhost，复杂的鉴权、分片和断线重连全交给大使扛。\n\n一句话决策法则：能一个容器搞定绝不拆两个；一旦要拆多容器，待会 4.3 节我会教你优先用原生 Sidecar 来替代传统写法。配套的实验 02 Lab 2 和 Lab 11 会带大家亲手演练多容器协作和日志边车。",

  "slide-06":
    "搞懂了 Pod 的逻辑主机壳子，4.2 节我们钻进容器内部，逐一梳理日常编写 YAML 最常打交道的五个核心配置要素，从镜像拉取策略一直讲到生产安全加固基线。\n\n千万别觉得拉取策略、启动命令覆盖、环境变量、标签注解和安全上下文都是些边角基础项。我在生产里处理过大量莫名其妙的 ImagePullBackOff、容器启动即退出、Service 突然断流以及容器内 root 提权隐患，追到根上全都是这五个地方没吃透埋的雷。我们先从第一个最容易踩坑的 imagePullPolicy 说起。",

  "slide-07":
    "imagePullPolicy 决定 kubelet 每次拉起容器时要不要连远端仓库校验镜像。三个取值语义很清晰：IfNotPresent 是本地有就复用、没有才拉；Always 是每次启动都发一次 HEAD 请求校验 digest，摘要变了就拉新层、没变就用缓存；Never 则彻底断网，只认节点本地预加载的镜像，专供离线气隙机房。\n\n这里藏着一个面试和排障超高频的隐藏规则：如果你在 YAML 里没写 imagePullPolicy，Kubernetes 会按你的镜像 tag 自动推导默认策略！只要带了明确版本号，比如 nginx:1.27.3，系统认为版本不可变，默认给你 IfNotPresent；但如果你写了 :latest，或者干脆省略了 tag，系统把 latest 视作随时会被覆盖的“移动靶”，默认强制设为 Always！\n\n所以生产环境有一条死规矩：严禁使用 :latest。我见过不止一次惨案，某服务用了 :latest，大促高峰扩容时节点本地明明有镜像缓存，偏偏镜像仓库鉴权抖动了两分钟，结果因为默认 Always，新扩出来的几十个 Pod 全部卡死在 ImagePullBackOff，而且不同时间扩出来的副本跑的甚至不是同一版代码，连回滚都没法回。记住铁律：永远用不可变语义化版本号甚至 @sha256 摘要，配合 IfNotPresent。课后在实验 02 Lab 4 可以亲手验证。",

  "slide-08":
    "接下来看 command 和 args，这两个字段跟 Dockerfile 里的 ENTRYPOINT 和 CMD 极易搞混，先记住一一对应的替换关系：Kubernetes 的 command 覆盖 Dockerfile 的 ENTRYPOINT，用来换启动程序；args 覆盖 CMD，用来换启动参数。\n\n重点来了，请大家特别留意屏幕下方三条覆盖规则，这里有一个生产极易踩错的细节：第一，只写 args 不写 command，镜像原本的 ENTRYPOINT 照常跑，只是把传给它的参数换成你的 args。第二，只写 command 不写 args，大家注意，屏幕上提醒必要时清掉 args，实际上在 Kubernetes 和容器运行时的严格规范里，只要你单独定义了 command，镜像原本的 ENTRYPOINT 和 CMD 会一并被彻底丢弃，完全不会复用原来的 CMD！第三，command 和 args 都写，那自然是程序和参数全按你说的算。\n\n因为规则微妙，我的生产习惯是只要需要覆写命令，就把 command 和 args 成对写清楚，杜绝任何隐式依赖。另外记住一个 CKA 考场必背命令细节：用 kubectl run 命令行覆写启动程序时，在 v1.38 下同样必须带上 --command -- 双横杠分隔符，比如 kubectl run debug --image=busybox:1.36 --command -- sh -c 后面跟你的脚本，漏了 --command 它会当成 args 传进去直接报错。",

  "slide-09":
    "再看环境变量、标签和注解，把它们的边界划清楚，能帮你少走很多弯路。\n\n先看左边环境变量，你可以直接写死静态值，也可以在后面第 8 章从 ConfigMap 和 Secret 引用，或者用 Downward API 注入 Pod 自身信息。但一定要认清环境变量的两条硬边界：第一，环境变量只在进程启动那一瞬间注入一次，运行时改了后端配置也没法热更新；第二，别往环境变量里硬塞大段多行配置文件，复杂配置文件或需要热加载的参数一律走卷挂载。\n\n再看右边，标签和注解千万别混用。标签 Label 是整个 Kubernetes 里最关键的“被管理凭据”，Deployment 靠它认领副本，Service 靠它筛选后端 Pod。生产排障时有一个经典巧招，也对应一个经典事故：如果你把一个正常 Pod 的标签改错了一个字母，它会瞬间被 Service 从流量池里摘除，而且 Deployment 会立刻发现少了一个符合条件的副本，马上补建一个新 Pod，而改错标签的那个 Pod 就成了无人认领的“孤儿 Pod”——排障时我们偶尔会故意这么干来摘出故障现场保留分析。而注解 Annotation 就像贴在盒子上的备注贴纸，比如记录发版原因的 change-cause 或监控采集开关，供工具和人看，绝不参与 Selector 筛选。",

  "slide-10":
    "最后看容器配置的第五块——SecurityContext 安全基线。很多同学觉得安全是第 12 章的事，现在先跑通就行，但我要提前给你种下最小权限的肌肉记忆。\n\n为什么？因为默认情况下容器里的主进程是以 root 也就是 UID 0 身份运行的，而所有容器共享宿主机同一个 Linux 内核。一旦你的 Web 应用爆出一个远程代码执行漏洞，黑客拿到容器里的 root，再配合某个内核提权漏洞，就极有可能实现容器逃逸，把整台宿主机乃至同机其他业务一锅端掉。\n\n看左边的标准加固写法，SecurityContext 分 Pod 级和容器级两层：Pod 级统一约束所有容器，容器级做更细的覆盖。这四个核心开关建议你直接背下来当作模板：第一，runAsNonRoot: true 配合 runAsUser: 1000，硬性禁止 UID 0 启动；第二，readOnlyRootFilesystem: true 把根分区锁成只读，攻击者就算进来了也写不了木马、改不了二进制，应用确实要写临时文件就单独挂一个 emptyDir 卷；第三，capabilities.drop 设为 ALL，把像 SYS_ADMIN、NET_RAW 这些高危内核能力全剥干净；第四，allowPrivilegeEscalation: false 堵死子进程通过 setuid 提权的路，再配合 RuntimeDefault 的 seccompProfile 限制系统调用。今天先靠自觉写规范，到了第 12 章，Pod Security Admission 会在准入层强制拦截不达标的 Pod。",

  "slide-11":
    "进入 4.3 节，这一节是我们第 4 章含金量最高、也是 Kubernetes 近几年演进最漂亮的一块——Init 容器与原生 Sidecar 容器。\n\n很多同学刚开始写多容器 YAML 时，总分不清哪些前置动作该放进 Init 容器、哪些伴随能力该放进 Sidecar，更不知道过去把边车直接塞进 containers 数组时，曾让无数一线工程师为启动竞态、Job 永远卡死和关停丢日志头疼了整整七八年。而在咱们的 Kubernetes v1.38 集群里，只需一行优雅的配置就能彻底终结这些历史痛点。下面我们一页一页把它们拆透。",

  "slide-12":
    "先看普通 Init 容器，我把它叫做主应用启动前的“先决条件执行器”。生产里经常遇到这些前置动作：主程序启动前必须等数据库 3306 端口或注册中心先就绪，不然一启动连不上库就疯狂 CrashLoopBackOff；或者要先从对象存储把大模型权重、配置文件拉到共享卷里，顺手用 chown 改好持久化卷目录权限；或者做一次本地缓存预热。\n\n千万别把这些脏活累活全塞进主容器启动脚本里，既混杂逻辑，又会拖慢主程序启动导致被探针误杀。把它们拆进 Init 容器，记住右边这四条铁律：第一，严格串行，按 YAML 顺序一个接一个跑，前一个必须以退出码 0 成功结束，下一个才会启动；第二，失败从头重跑，只要中间某个 Init 失败，在 Always 策略下 kubelet 会从第一个 Init 开始全量重来，这是为了保证共享卷里的中间状态具备幂等确定性；第三，镜像独立更安全，主容器可以放心地用连 shell 和 curl 都没有的极简 distroless 镜像大幅缩小攻击面，把各种初始化工具全留在 Init 镜像里；第四，普通 Init 做完就撤，不支持任何持续健康探针。实验 02 Lab 3 会让你亲手观察它的串行启动过程。",

  "slide-13":
    "接下来，在看清原生 Sidecar 的威力之前，我先跟大家倒倒苦水——过去没有原生 Sidecar 的年代，我们只能把日志采集器、Envoy 代理或者数据库代理直接塞进 spec.containers 数组里，和主容器平起平坐。这种传统 Sidecar 在生产里把大家坑惨了，暴露出四个致命痛点：\n\n第一，启动没顺序。代理和主应用并发启动，要是主应用启动得太快，第一批请求打向 localhost 代理端口时代理还没初始化好，直接满屏 Connection Refused！第二，Job 批处理永远卡死。跑离线报表或数据迁移 Job 时，主容器明明早就 exit 0 跑完了，可旁边那个日志采集 Sidecar 还在 Running，Job 控制器就觉得 Pod 没结束，永远变不了 Completed，以前大家被迫写各种脏脚本发信号或者调本地接口去强杀边车！第三，关停没顺序。删除 Pod 时 kubelet 同时给所有容器发 SIGTERM，代理要是比主应用早死一秒，主应用最后几秒的收尾请求和崩溃日志全丢在半路。第四，普通 Init 容器用不了边车，比如你想在 Init 阶段通过本地代理连数据库跑 Schema 迁移，此时 containers 里的代理压根还没起！\n\n大家顺着表格最右侧那列绿色高亮往下看，原生 Sidecar 几乎是以一己之力把这四个历史沉疴全部根治了。翻到下一页，看看它到底是怎么做到的。",

  "slide-14":
    "大家看屏幕上这句核心口诀：原生 Sidecar 的生命线就是“先起、后死、全程护航”！它从 v1.28 Alpha、v1.29 Beta 一路打磨，在 v1.33 正式 GA，到了咱们的 Kubernetes v1.38 已经完全成熟且默认开启。\n\n看左下角的 YAML，语法简直优雅到不可思议：你不需要学任何新对象，只需要把代理或日志边车写进 spec.initContainers 里，然后单独给这个容器加上一行 restartPolicy: Always！就这一行开关，直接改变了它的生命周期。\n\n顺着顶部的流程图走一遍：第一，确定性顺序启动——前面的普通 Init 跑完退出后，kubelet 启动原生 Sidecar，而且它完整支持 startupProbe、readinessProbe 和 livenessProbe，直到它的 startupProbe 通过确认代理真就绪了，kubelet 才会放行后续的 Init 容器和主业务容器，启动竞态彻底消失！第二，运行期伴随护航——它在整个 Pod 运行期间保持常驻，崩溃了会独立自动重启，而且注意观察点，它会计入 Pod 的 READY 容器总数，比如在实验 02 Lab 13 里你会看到 Pod 显示 2/2 Running。第三，优雅逆序收尾——在 Job 场景下，只要所有主容器正常退出了，kubelet 会自动给原生 Sidecar 发 SIGTERM 让它体面退出，Job 顺利变成 Complete 1/1，彻底告别卡死！在长期服务滚动更新删 Pod 时，kubelet 也是严格先等主容器排空退出，最后才关停原生 Sidecar，一滴日志和收尾流量都不丢。今后只要是新项目，长期伴随主容器的边车，一律无脑上原生 Sidecar！",

  "slide-15":
    "搞定了多容器编排，4.4 节进入全章与线上稳定性最息息相关的核心模块——容器生命周期管理。\n\n很多团队的集群明明资源充裕，却依然在每次发版时抖出 502、或者因为一个慢启动接口陷入无限重启循环，根因几乎都藏在生命周期细节里。这一节也是 CKA 域 2 和域 5 排障的绝对高频重灾区：我们会把容器状态和退出码、三探针协作流、四种探测方式，以及如何用 preStop 实现真正的零停机发布全部讲透。先从容器状态和退出码看起。",

  "slide-16":
    "当你敲 kubectl describe pod 或者看 status.containerStatuses 时，每个容器永远只处在三种状态之一：Waiting 表示卡在启动前置阶段，比如常见的 ContainerCreating、PodInitializing、ImagePullBackOff 和 CrashLoopBackOff；Running 表示主进程正在跑；Terminated 表示已经退出，而且一定会留下最宝贵的破案线索——退出码 Exit Code。\n\n记住这几个排障必背退出码：0 代表正常结束；1 或 2 通常是业务报错或 Shell 参数写错，第一时间敲 kubectl logs 加上 -p 参数看它上一次崩溃前留下的遗言；126 和 127 是没执行权限或镜像里压根没这个命令；143 等于 128 加 15，说明收到了正常的 SIGTERM 终止信号，滚动更新和节点驱逐都会产生它；最臭名昭著的是 137，等于 128 加 9，代表被内核发 SIGKILL 强杀了——见到 137，你的第一怀疑方向永远是内存超限触发 OOMKilled，其次才是存活探针或优雅终止超时被强杀。\n\n再看下方 Pod 级的 restartPolicy，注意除了刚才讲的原生 Sidecar 可以单独写 Always，普通重启策略都是定在 Pod 级的：Deployment、StatefulSet、DaemonSet 这类常驻服务只能用默认的 Always；Job 和 CronJob 常用 OnFailure（只有非 0 异常退出才重试）或者 Never（失败绝不重启，方便排障保留失败 Pod 现场）。接下来看守护容器健康的三兄弟——三种探针。",

  "slide-17":
    "很多同学刚接触 Kubernetes 时觉得一个探针不就够了吗，干嘛整出三个？其实它们分别回答了三个完全不同的运维问题，混成一个反而会酿成大祸。第一个是 readinessProbe 就绪探针，问的是“你现在能接流量了吗？”，它决定该 Pod IP 是否放进 Service 的 EndpointSlice 列表。最核心的特点是：就绪探针失败时只摘除流量，绝不重启容器！这样应用预热缓存或下游瞬时抖动时，它只暂避新流量，恢复后自动归队，避免大规模无谓重启。\n\n第二个是 livenessProbe 存活探针，问的是“你是不是假死了？”。生产里经常碰到 Java 进程明明还在、PID 1 没退，但线程池死锁或 Full GC 卡死彻底不响应。这种“植物人”状态单靠 restartPolicy 救不了，必须靠存活探针连续失败达到阈值，由 kubelet 强杀重建实现自愈。\n\n第三个是 startupProbe 启动探针，问的是“你启动彻底完成了吗？”，专治慢启动应用，比如 JVM 预热或加载几十 GB 的大模型。如果冷启动要 90 秒，直接配默认 30 秒超时的存活探针，每次加载到 30 秒就会被反复误杀进死循环！实验 02 Lab 8 会让你亲眼看到就绪摘流和存活重启的区别，翻到下一页看三者如何精密配合。",

  "slide-18":
    "大家顺着上面这张协作流程图看清时间线：容器拉起后，只要你配了 startupProbe，在启动探针通过之前，readinessProbe 和 livenessProbe 会被完全按住、根本不介入！比如给慢启动服务设个 periodSeconds 10 秒、failureThreshold 30 次，最多给足 5 分钟启动窗口，一旦启动成功，startupProbe 功成身退，后续运行期才正式移交给就绪探针和存活探针并行巡检。\n\n中间这几个核心参数的默认值大家一定要门清：initialDelaySeconds 默认 0，有了 startupProbe 后它往往可以设小甚至省略；periodSeconds 默认每 10 秒探一次；timeoutSeconds 单次超时默认只有 1 秒，高负载接口如果响应慢很容易误判，生产常调到 2 到 5 秒；failureThreshold 连续失败几次才算挂，默认 3 次；successThreshold 连续成功几次算恢复，注意 liveness 和 startup 规范要求必须为 1。\n\n最后盯死底部那条血泪铁律：千万别把外部数据库或下游微服务的连通性检查写进 livenessProbe！我亲历过一次全站雪崩，某个核心微服务的存活探针去 ping 了一次 MySQL，结果数据库主从切换抖动了 15 秒，全集群两百个业务 Pod 同时存活探针失败、集体被 kubelet 杀掉重启，重启时的海量初始化连接直接把刚切好的数据库再次打趴！记住分工：liveness 只查自己进程轻量级存活，比如 /livez；涉及外部依赖能不能接业务，统统交给 readiness 的 /readyz。",

  "slide-19":
    "知道三个探针干什么之后，再看 kubelet 具体怎么去探测容器。目前有四种官方方式，按协议对号入座就行。\n\n最常用的是 httpGet，kubelet 往容器指定端口和路径发 HTTP GET 请求，只要返回状态码在 200 到 399 之间就判定健康，绝大多数 Web 和 REST 微服务首选它。第二种是 tcpSocket，kubelet 尝试和端口完成一次 TCP 三次握手，连得上就过，非常适合 MySQL、Redis、Kafka 这些非 HTTP 协议中间件。第三种是 exec，直接在容器里执行一段命令，返回退出码 0 算成功，适合没有监听端口的后台消费者去检查本地心跳文件或队列状态，但注意每次 exec 都要在容器里 fork 进程，CPU 开销比 HTTP 和 TCP 高不少，千万别把探测周期设成一两秒把节点拖慢。第四种是 v1.24 起支持的原生 grpc 探针，只要你的 gRPC 服务实现了标准的 grpc.health.v1.Health 协议并返回 SERVING，就不用再为了健康检查额外多开一个 HTTP 端口了。\n\n顺带提醒一句，写 httpGet 探测路径时，别偷懒配一个永远返回 200 的静态首页，而要提供一个真正反映应用工作线程健康的轻量端点。下面我们看生产零停机发布最关键的一关——生命周期钩子与优雅终止。",

  "slide-20":
    "这页图大家一定要彻底吃透，它解释了一个困扰无数团队的线上怪象：明明配了 maxUnavailable 为 0 和就绪探针，为什么某电商 API 每次高峰滚动更新，监控还是稳定冒出一小撮 502 错误？\n\n秘密就在屏幕上的两条异步并行链路！触发删除那一刻，上方链路 A 开始从 EndpointSlice 摘除旧 Pod，再同步全集群节点的 kube-proxy 和七层网关刷新转发规则，往往要耗时几百毫秒到数秒。与此同时，下方链路 B 在宿主机立刻开跑：如果不配 preStop，kubelet 瞬间发 SIGTERM，业务一收到信号就关闭监听端口，可链路 A 的规则还没刷完，在途新请求撞上关闭端口直接炸出 502！\n\n根治办法非常干脆：在链路 B 最前面加上阻塞式 preStop 钩子执行 sleep 8，卡住容器 8 秒等链路 A 把全网流量彻底摘净，再发 SIGTERM 排空存量连接！记住 preStop 也消耗宽限期预算，若排空还需 60 秒，务必把默认 30 秒的 terminationGracePeriodSeconds 调大到 80 秒以上防超时 SIGKILL，原生 Sidecar 也会在主容器退完后逆序关闭。另外启动期的 postStart 钩子与主进程异步并发，失败会触发容器重启。实验 02 Lab 9 带大家亲手实测。",

  "slide-21":
    "讲完生命周期，我们进入 4.5 节，资源模型。在多租户共享集群里，如果大家都不守规矩、不标明自己要多少 CPU 和内存，就像合租房里没人管水电，只要有一个室友发生内存泄漏，整台物理机上的所有无辜业务都得跟着陪葬。\n\n这一节除了帮你彻底分清传统的 requests、limits，以及节点内存告急时 kubelet 按 QoS 三档驱逐的先后顺序，还会重点拆解 Kubernetes v1.38 刚刚转正 GA 的明星能力——Pod 级共享资源池，以及让容器认识自己的 Downward API。我们先从两个基础概念的底层差别说起。",

  "slide-22":
    "很多同学天天在 YAML 里写 requests 和 limits，却没分清它们分别归谁管、什么时候生效。requests 叫请求量，是给 kube-scheduler 看的“调度承诺”——帮我找剩余可用资源足够多的节点并占住额度，同时它也是第 7 章 HPA 计算利用率的分母。limits 叫上限值，是给宿主机 kubelet 和 cgroups v2 看的“运行时硬天花板”，直接写进内核的 cpu.max 和 memory.max。\n\n最核心的差别在于 CPU 和内存超限后的命运天差地别：CPU 属于可压缩资源，超出 limits.cpu 时 Linux 内核 CFS 调度器只做节流 throttling，进程变慢、延迟上升，但绝不会死；内存属于不可压缩资源，程序申请的页表空间没法凭空挤小，一旦撞上 limits.memory，内核 OOM Killer 会毫不留情发 SIGKILL 强杀进程，留下退出码 137！\n\n因此生产治理有条铁律：内存 limits 是防单容器泄漏拖垮整台节点的最后底线，必须强制设置；而 CPU limits 则要权衡，延迟极敏感的服务在配好 requests 和监控前提下，有时会放宽或不设 CPU limits，避免宿主机明明有空闲核却遭遇内核节流尖刺。实验 02 Lab 10 会带大家亲手压出节流和 OOM 137。",

  "slide-23":
    "那如果在生产 YAML 里偷懒，少写甚至不写 requests 和 limits 会发生什么？看左边卡片的三种情况：只写 requests 不写 limits，调度时有地方住，可跑起来一旦内存泄漏就会无限吞噬宿主机剩余内存，把同机所有正常业务全带进沟里；只写 limits 不写 requests，Kubernetes 会自动帮你把 requests 补成等于 limits 的值；如果两个都不写，调度器觉得你不要资源随便塞，跑起来又没上限，是集群里最危险的“定时炸弹”。\n\n为了在节点内存真的告急时有章法地断尾求生，kubelet 根据每个 Pod 的资源声明自动划分了三个 QoS 服务质量等级，决定驱逐和 OOM 强杀的先后顺序。最底层叫 BestEffort，什么都没写，资源一紧张第一个被杀。中间叫 Burstable，至少有一个容器写了 requests 或 limits 但不满足最高档，排在第二批被清理。最高档叫 Guaranteed，要求 Pod 里每一个容器都同时设置了 CPU 和内存的 requests 和 limits，而且两者完全相等——它享受最高级保护，节点压力再大也是最后才动它。\n\n所以生产分级非常清晰：核心数据库、支付交易等命脉服务配 Guaranteed；绝大多数常规微服务配 Burstable 兼顾利用率和突发弹性；BestEffort 只允许出现在测试环境。实验 02 Lab 12 会让你同时起三个 Pod，用 CKA 高频的 jsonpath 技巧直接观察 status.qosClass 的值。",

  "slide-24":
    "讲完传统容器级配额，我们立刻来看 Kubernetes v1.38 正式转正 GA 的明星特性——Pod 级 resources！先想想过去写多容器 Pod 时的憋屈：一个 Pod 里既有主应用，又有 Envoy 和日志采集原生 Sidecar，传统模型逼着你必须给每个容器单独拍脑袋切小块 limits。日志边车平时只吃 30Mi，报错打日志瞬间飙到 250Mi——给小了立刻 OOMKilled 丢日志，给大了平时 99% 时间白白占着调度额度形成资源碎片，而且主应用和边车的高峰往往错峰，却没法互相借用。\n\n看左侧示意图和右侧的 v1.38 标准 YAML：现在可以直接在 spec.resources 下为整个 Pod 声明共享资源池，比如总计 requests 1 核 1Gi、limits 2 核 2Gi。调度器直接按 Pod 级总请求选节点，运行时 cgroups v2 把整个 Pod 放进统一父控制组施加总上限，内部主容器和原生 Sidecar 高峰期可弹性借用彼此空闲的 CPU 和内存，绝不突破总池天花板。\n\n当然，你依然可以按需给单个容器叠加细粒度容器级 limits 受总池封顶；再配合 v1.35 GA 的原地垂直扩缩容 In-Place Pod Vertical Scaling，连改配额都不用重启 Pod。一句话选型：单容器继续用容器级配额，多容器特别是带原生 Sidecar 的新服务，优先上 Pod 级 resources！",

  "slide-25":
    "资源模型之后，再补一个小巧但非常实用的机制——Downward API，它解决的核心问题是：怎么让运行在容器里的代码“认识自己”？\n\n举个生产里天天见的场景：你的微服务要把错误日志和链路追踪上报给监控系统，日志里需要打上“我是哪个 Pod、跑在哪个命名空间、我的 Pod IP 是多少、我落在哪台宿主机节点上”。代码里总不能把这些动态生成的名字写死，也没必要为了拿自己的名字去专门调 Kubernetes API Server 还得配一套 RBAC 权限。\n\nDownward API 可以直接把 Pod 自身元数据注入容器，分两种方式。第一种通过环境变量，像右边代码那样用 fieldRef 或 resourceFieldRef 注入 Pod 名、命名空间、节点名、Pod IP、ServiceAccount 名以及 CPU 和内存限额。第二种通过 downwardAPI 文件卷挂载，除了上面那些，还能把 Pod 的 labels 和 annotations 挂载成只读文件——注意这两个关键区别：labels 和 annotations 是不能直接进环境变量的，而且只有文件卷挂载才支持标签变更后自动热更新！最后记住分工边界：Pod 自身身份信息用 Downward API，外部业务配置和密码统统走第 8 章的 ConfigMap 和 Secret。",

  "slide-26":
    "在收尾之前，我们把第 4 章的零件串成一条完整时间轴，走一遍 Pod 从出生到消亡的全景状态机。第一步提交清单后进入 Pending；第二步 kube-scheduler 按 requests 过滤打分绑定到 node2；第三步 kubelet 先拉起 pause 沙箱稳住网络和 Pod IP，再拉镜像、串行跑普通 Init、拉起原生 Sidecar 并等其过启动探针，此时容器处于 Waiting。\n\n第四步主容器进入 Running，postStart 钩子并发触发；第五步 startupProbe 通过后 readinessProbe 放行，Ready 变 True 加入 Service 的 EndpointSlice 接流量，同时 livenessProbe 防假死。第六步迎来滚动更新或删除，Pod 变 Terminating，网络面异步摘流的同时，kubelet 先跑 preStop sleep 等规则收敛，再发 SIGTERM 排空连接、超时 SIGKILL 兜底，最后逆序停原生 Sidecar。第七步，Job 场景主容器全 exit 0 落到 Succeeded；常驻服务就算中途 OOM 退出码 137 挂掉，ReplicaSet 控制循环也会立刻补建自愈。\n\n记住一线排障口诀：定位卡点永远看两处——宏观阶段看 status.phase，微观死因看 status.conditions 的 Ready 字段和 kubectl describe pod 最底部的 Events 时间线。",

  "slide-27":
    "用一分钟把第 4 章的八大核心沉淀再压实一遍。我们从 Pod 是靠 pause 沙箱共享网络、IPC、UTS、存储卷和生命周期的逻辑主机出发，明确了多容器的 Sidecar、Adapter、Ambassador 三种模式；理清了由 tag 推导拉取策略、command 与 args 覆盖规则、SecurityContext 最小权限基线；吃透了普通 Init 容器“做完就撤”与原生 Sidecar“先起、后死、全程护航”的代际跨越；打通了三探针各司其职以及用 preStop 破解异步摘流 502 竞态的零停机秘诀；最后落地到 requests 与 limits、CPU 节流与内存 OOM 137、QoS 三档以及 v1.38 GA 的 Pod 级共享资源池。\n\n特别提醒大家，配套的实验 02 已经全面升级到 13 个 Lab，除了前 10 个覆盖基础、探针、钩子和资源压测的必做实验外，强烈建议把 Lab 11 日志边车、Lab 12 QoS 观察和 Lab 13 原生 Sidecar Job 一口气全跑通！打牢了 Pod 这块砖，下一章第 5 章我们马上认识“管 Pod 的人”——Deployment、StatefulSet、DaemonSet、Job 和 CronJob。",

  "slide-28":
    "最后留这六道思考题给大家课后自检，我现场顺手把最关键的几道题眼点一下。\n\n第一题，内存超限比 CPU 危险得多，因为 CPU 可压缩只是 CFS 节流变慢，而内存不可压缩直接触发 OOM Killer 退出码 137 杀进程；而且第五题紧跟着考你，如果生产只设内存 requests 不设 limits，单个内存泄漏容器能直接把整台物理机吃干抹净，连累同机所有健康业务。第二题，90 秒冷启动应用直接上默认 30 秒超时的 livenessProbe 会被反复误杀进 CrashLoopBackOff，靠 startupProbe 屏蔽前期检查才能根治。第三题，preStop 里的 sleep 是为异步刷新 EndpointSlice 和 kube-proxy 规则抢出时间窗口，如果业务本身还要 60 秒排空，必须同步把 terminationGracePeriodSeconds 调大到 75 到 80 秒以上。第四题，普通 Init 做完即退，而声明了 restartPolicy: Always 的原生 Sidecar 则长期伴随且能顺畅配合 Job 收尾。\n\n最后盯紧底部蓝框里的 CKA 高频考点，这一章横跨工作负载和排障两大高权重考域，课后请立刻打开实验 02 动手把 13 个 Lab 拿下。第 4 章到此结束，我们第 5 章见！"
};
