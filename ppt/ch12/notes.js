"use strict";

module.exports = {
  "slide-01":
    "大家好，我们接着进入第 12 章《准入与容器安全》。上一章我们把“你是谁”和“你能干什么”锁死了，但大家想一个非常现实的问题：哪怕一个研发是合法员工，也有权限在生产命名空间创建 Pod，如果他为了图省事，在 YAML 里随手加了一句 privileged 为 true，或者把宿主机根目录挂载进了容器，又或者拉了一个不明来源的 latest 镜像，RBAC 能拦住他吗？答案是拦不住。\n\n所以这一章我们要正式打开 API Server 的第三道门——准入控制，并顺着往容器内部和软件供应链纵深推进，把 v1.38 的 Pod Security Admission、原生 CEL 策略、SecurityContext 降权加固以及 Cosign 供应链签名串成一条完整防线。我们翻到下一页看学习目标。",

  "slide-02":
    "大家看屏幕上这七条学习目标，我们把它收拢成平台侧和应用侧两条并行的主线。在平台侧，我们要彻底摸清准入流水线的先后顺序，搞懂 LimitRange、ResourceQuota、PSA 这些内置控制器到底怎么工作，掌握命名空间级别的 PSA 安全红线，以及 v1.38 已经非常成熟的原生 CEL 策略引擎 ValidatingAdmissionPolicy。\n\n在应用侧，我们要学会用 SecurityContext 把容器权限层层剥离，分清 Pod 级和容器级字段的生效与覆盖关系，把“应用自觉加固”和“平台强制拦截”真正咬合起来，同时把私有镜像仓库凭据和供应链验签补齐。配套的实验 09 Lab 7、Lab 8 以及推荐的 Lab 13 都会带大家亲手验证。我们先进入 12.1 节，走进第三道门。",

  "slide-03":
    "大家回忆一下第 7 章做实验时的两个现象：你提交一个没写 requests 的 Pod，创建完一看它竟然自动补上了默认值；或者你多起了一个 Pod，直接弹出 exceeded quota 的 Forbidden 报错。很多人以为这是调度器干的，其实全都不对，那些动作全都发生在对象写入 etcd 之前的最后一道闸门——准入控制。\n\n打个生活中的比方：进机场时，查身份证是认证，核验登机牌是授权，而把行李放上 X 光机开箱安检就是准入控制——发现违禁品直接扣下，少贴了行李牌安检员还能先帮你补打一张。我们翻到下一页，看这条准入流水线的完整结构。",

  "slide-04":
    "大家顺着屏幕从左到右看，请求过了认证和授权之后，在落盘进 etcd 之前，第三道门内部并不是一锅炖，而是严格拆成三个先后阶段：第一阶段是 Mutating 变更准入，第二阶段是 Object Schema 格式校验，第三阶段才是 Validating 校验准入。只要 Validating 阶段有任何一个控制器投了反对票，请求立刻返回 403 Forbidden，绝不会写入 etcd。\n\n这里有个面试和 CKA 高频必问的底层问题：为什么必须“先 Mutating 修改、再 Schema 校验、最后 Validating 检验”？道理非常硬核：因为 Mutating 阶段会实质性改写你的对象，比如 LimitRange 会补全默认的资源 limits，ServiceAccount 插件会注入默认 Token，服务网格 Istio 还会往 Pod 里塞进一个 Sidecar 容器。如果反过来先校验再修改，要么没补默认值前就被 ResourceQuota 误杀了，要么后注入的 Sidecar 直接绕过了安全红线！夹在中间的 Schema 校验则是为了兜底，防止某个修改插件把对象字段改坏了。在 v1.38 生产环境里，我们的第三道门主力就是 PSA、原生 CEL 策略和按需引入的外部 Webhook。下一页我们放大看这两类控制器的分工。",

  "slide-05":
    "对照这张表，大家就能把修改型 Mutating 和校验型 Validating 分得清清楚楚。Mutating 控制器手里握着改写权，负责补默认值、注入默认配置；Validating 控制器是只读的裁判，只看最终定型的对象合不合规，不合规一票否决。\n\n这里顺便破除一个很多人的误解：大家别以为每个准入控制器要么纯 Mutating、要么纯 Validating。像第 7 章讲过的 LimitRange，实际上同时注册在了两个阶段——第一轮 Mutating 先给没写资源声明的容器填上默认值，等到了第二轮 Validating 再拿填完后的完整数值去核对有没有超过单 Pod 上下限。所以以后你在生产里排障，只要看到 exceeded quota、violates PodSecurity 或者自定义策略拒绝的 403 报错，不用去翻调度器日志，一眼就能锁定它倒在了 Validating 准入这一关。下面我们把全课程遇到的内置准入控制器汇总到一起。",

  "slide-06":
    "大家看这张表，会有一种把前面十几章知识突然串珠成链的感觉。第 7 章管单 Pod 资源上下限的 LimitRange、管命名空间总量配额的 ResourceQuota，第 11 章负责核验 SA 存在并按需挂载 Bound Token 投影卷的 ServiceAccount 控制器，加上今天要精讲的 PodSecurity，全都是编译在 kube-apiserver 进程内部的内置准入控制器。\n\n我还特别想提一下最后一行很容易被忽略的 NamespaceLifecycle。大家在生产里删命名空间的时候，经常遇到命名空间卡在 Terminating 状态，这时候如果你往里面强行 apply 一个新 Pod，API Server 会瞬间拒绝你，这就是 NamespaceLifecycle 在兜底，防止正在销毁的命名空间里继续长出孤儿资源。理清了整个准入舞台之后，接下来我们请出今天的第一位主角——Pod Security Admission。",

  "slide-07":
    "先跟大家交代一下历史包袱：以前老版本的 Kubernetes 用的是 PodSecurityPolicy，简称 PSP。但 PSP 需要和 RBAC 纠缠在一起，语义晦涩、极难灰度，生产一开错就容易把业务部署全线打断，所以官方早在 v1.21 就宣布弃用，v1.25 已经彻底移除了。现在我们在 v1.38 环境下，遇到任何老教程或者老 Helm Chart 还在写 PSP，直接跳过，全面认准内置的 Pod Security Admission，简称 PSA。\n\nPSA 的设计极其克制清爽：不引入任何额外 CRD，直接通过给 Namespace 打标签，把官方的 Pod 安全标准按三个安全级别、三种执行动作落地。我们翻到下一页，把这三个级别到底拦什么彻底拆明白。",

  "slide-08":
    "大家想一想，光靠开发团队在每个 Pod 里“自觉”写安全配置，在几百个微服务的生产环境里根本靠不住。PSA 做的事情，就是把安全标准变成命名空间级的铁律，不达标连 etcd 的门都进不去。\n\n这三个级别是由松到严逐级叠加的。第一级 privileged 完全不限制，只留给 kube-system、CNI 网络插件或者 CSI 存储驱动这类必须操作宿主机底层的系统命名空间——千万别一时兴起给 kube-system 打上 restricted，否则 Calico 和 kube-proxy 瞬间全挂。第二级 baseline 是大多数存量业务起步的默认底线，一口气封死了特权容器、hostPath 挂载、hostNetwork、hostPID、hostIPC 以及 SYS_ADMIN 等高危内核能力，对规范的普通业务几乎零改造成本。\n\n第三级 restricted 是面向核心业务和金融多租户的纵深加固，在 baseline 的全部禁令之上，强制要求以非 root 运行、禁止权限提升、丢弃全部 Linux 能力（只允许按需加回 NET_BIND_SERVICE）、限制卷类型白名单，并且必须显式声明 seccompProfile。这里面很多同学对 seccomp 还比较陌生，我们翻到下一页单独把它讲透。",

  "slide-09":
    "很多开发同学第一次开 restricted，报错提示缺 seccompProfile 的时候一头雾水：这玩意儿到底是干嘛的？其实原理非常直观。Linux 内核一共提供了三百多个系统调用，但一个普通的 Web 或者微服务容器，日常跑起来真正用到的可能也就几十个，根本不需要 mount 挂载文件系统、kexec_load 加载新内核或者 ptrace 调试其他进程。\n\n如果默认不配 seccomp，状态就是 Unconfined，相当于所有系统调用敞开大门，一旦业务代码有远程命令执行漏洞，攻击者就可以拿高危系统调用去撞击内核漏洞实现逃逸。而加上 seccompProfile 的 type 为 RuntimeDefault，就会立刻套用 containerd 内置的系统调用安全白名单，把几十个最危险的调用直接拦截在内核门外，且几乎不影响正常业务性能。\n\n顺带提两个现代内核加固字段：v1.30 已经 GA 的 appArmorProfile 原生字段，可以直接替代过去笨重的注解写法；v1.33 GA 的 hostUsers 为 false，更能启用 Linux User Namespace，让容器里的 root 映射到宿主机上也只是毫无特权的普通 UID。接下来我们看怎么给命名空间贴上 PSA 标签并安全灰度落地。",

  "slide-10":
    "PSA 最讨人喜欢的地方，就是它提供了 enforce、audit 和 warn 三种可以同时叠加的动作。大家看屏幕上这套生产黄金模板：我们给 app-prod 命名空间先打上 enforce 等于 baseline 守住安全底线，同时叠加 audit 等于 restricted 和 warn 等于 restricted。这样做有什么好处？存量业务发布不会被一刀切打断，研发在终端提交 YAML 时立刻会收到黄色的 Warning 提醒，而安全团队则在审计日志里把所有不满足 restricted 的应用盘点得一清二楚，等存量全部改造清零，再丝滑地把 enforce 切到 restricted。\n\n这里有一个生产上血淋淋的避坑铁律，大家务必拿红笔记下来：千万不要把 enforce-version 留空或者写成 latest！在 v1.38 集群里，请务必显式锁定 enforce-version 等于 v1.38。为什么？因为如果不锁版本，未来你把集群升级到 v1.39 的时候，只要新版 Pod 安全标准稍微收紧了某一条 restricted 规则，原本跑得稳稳当当的 Deployment 一旦触发滚动更新或者节点驱逐重建，新 Pod 就会在准入阶段瞬间全线被拒！显式锁死版本号，升级集群后再按计划演进标签，才是稳健的生产运维姿势。",

  "slide-11":
    "万一真的有 Pod 撞上了 PSA 的红线，大家面对终端里一长串报错完全不用慌，学会像看体检报告一样抓里面的三个要素，十秒钟就能定位修复。\n\n大家看屏幕上的实测报错：第一要素是它明确报出了违反的级别和锁定版本号，这里是 baseline:v1.38，说明问题来自这个命名空间上的 enforce 和 enforce-version 标签；第二要素紧跟着给出了违反的具体规则名 privileged；第三要素括号里直接把修复方案喂到了嘴边——container bad must not set securityContext.privileged 等于 true。\n\n在真实排障或者 CKA 考场里，只要看到 violates PodSecurity，第一步敲 kubectl get ns 加上 --show-labels 核对当前命名空间的标签级别，第二步按括号里的具体提示修改 Pod 清单里的 securityContext，一次就能改对。下面我们就正式进入 SecurityContext，看看合规的加固 YAML 到底怎么写。",

  "slide-12":
    "第 1 章我们跑实验时大家就见过，很多官方镜像默认进容器敲 whoami 都是 root。容器和宿主机共享同一颗 Linux 内核，一旦以 root 启动再叠加不当配置，被攻破后极容易引发容器逃逸。屏幕右侧就是一套能够直接过 restricted:v1.38 的标准加固清单：Pod 级统一声明 runAsNonRoot 为 true、指定非零的 runAsUser 和 fsGroup 为 1000、开启 RuntimeDefault 的 seccompProfile；容器级则把根文件系统锁死只读，capabilities 先 drop ALL 再按需 add，最后加上 allowPrivilegeEscalation 为 false。\n\n这里给大家讲一个我在生产里救过无数次的真实踩坑案例：安全团队给新命名空间开了 enforce 等于 restricted，开发照着提示给官方的 nginx:1.27 镜像加上了 runAsNonRoot 为 true，结果 Pod 一直卡在 CreateContainerConfigError，describe 一看报错：container has runAsNonRoot and image will run as root。根因是什么？因为官方 nginx 镜像的 Dockerfile 默认就是 USER root，而且启动时要写 /var/cache/nginx、/var/run 并绑定 80 低端口，只设 runAsNonRoot 却不换镜像，kubelet 启动容器前直接就拦住了。\n\n最优雅的修法有两条：首选直接改用官方非特权镜像 nginxinc/nginx-unprivileged，默认 UID 101 监听 8080 端口，再给缓存和 pid 目录挂上可写 emptyDir；如果是短期确实改不动的遗留 root 镜像，优先评估 v1.33 GA 的 hostUsers 为 false 做 User Namespace 隔离，或者先放进单独的 baseline 命名空间限期整改，绝不能为了一个老应用把整个生产命名空间降级成 privileged！下一页我们把核心四个字段逐个拆解。",

  "slide-13":
    "我们从攻防对抗的视角，把这四个最核心的加固字段串起来看。第一组是 runAsNonRoot 配合 runAsUser，记住一定要成对使用：只写 runAsNonRoot 对默认 root 镜像会起不来，只写 runAsUser 万一后续有人误改回 0 就失去了拦截兜底，两者搭配才是完整的非 root 防线。\n\n第二项是 readOnlyRootFilesystem 为 true，把容器镜像层彻底锁成只读。黑客就算攻进容器，也没法把木马脚本落盘持久化，也没法篡改代码文件。这时候肯定有同学会问：根文件系统只读了，我的程序要写临时文件或缓存怎么办？记住云原生标准做法：应用日志一律打向标准输出 stdout，像 /tmp 或 /var/cache 这种必需的可写目录，精准挂载一个带 sizeLimit 限额的 emptyDir 卷即可，同时配合 Pod 级的 fsGroup 让挂载目录属组自动对齐非 root 进程，避免报 Permission denied。\n\n第三项 capabilities 先 drop ALL，把 SYS_ADMIN、NET_RAW 这些核弹级内核能力全砍掉，真正需要监听 80/443 低端口时才单独 add 一个 NET_BIND_SERVICE，甚至更推荐业务直接监听 8080 高端口，连 add 都不需要。第四项 allowPrivilegeEscalation 为 false 会在内核态置位 no_new_privs，彻底封死子进程借 setuid 可执行文件偷偷提权的后门。",

  "slide-14":
    "这一页帮大家把两个最容易绕晕的边界彻底对齐。先横着看配置层级：spec 下面的 securityContext 是 Pod 级，对 Pod 里所有容器同时生效，像 fsGroup 这种涉及共享卷属组的字段也只能写在 Pod 级；而 containers 下面的 securityContext 是容器级，只管当前这一个容器，如果 Pod 级和容器级同时写了同一个字段，比如 runAsUser，以容器级覆盖生效。\n\n再竖着看 SecurityContext 和 PSA 的关系，我习惯用六个字概括：“自觉”配合“强制”。SecurityContext 是业务 Pod 自己声明的加固细节，代表“我自觉遵守安全规范”，可如果你忘了写，它本身不会拦你；而 PSA 是平台管理员在命名空间上画下的红线，代表“你必须安全”，不达标直接拒绝创建。\n\n两者绝不是二选一，而是上下游的黄金搭档：PSA 的 restricted 级别强制检查的，恰恰就是我们刚讲完的这一整套 SecurityContext 字段。待会儿实验 09 的 Lab 7 会先带大家手动加固，Lab 8 再打上 PSA 标签验证强制拦截，正好完整体验“先自觉、后强制”。容器运行时的权限收紧了，但如果拉下来的镜像本身被投毒了怎么办？下一页我们看供应链安全。",

  "slide-15":
    "先说私有镜像仓库的访问凭据。生产集群拉取企业内部 Harbor、ECR 或 ACR 的镜像，需要用 kubectl create secret docker-registry 创建类型为 dockerconfigjson 的 Secret。这里注意两个实操细节：第一，imagePullSecrets 是命名空间级隔离的，每个用到私有仓库的命名空间都得单独建；第二，与其在几十个 Deployment YAML 里一遍遍重复写 imagePullSecrets，不如直接把它配置到对应的 ServiceAccount 上，同 SA 下的 Pod 会自动继承，拉镜像报 ImagePullBackOff 时记得优先核对 Secret 是否在同命名空间、域名是否拼写一致。\n\n但光靠私有仓库凭据和禁 latest 标签，还防不住构建流水线被投毒或者仓库里同一个版本标签被黑客悄悄覆盖篡改。所以现代云原生推崇屏幕上方这套基于 Sigstore 和 Cosign 的五步供应链闭环：CI 阶段尽量用 Distroless 精简镜像并生成 SBOM 物料清单；接着用 Trivy 或 Grype 扫描并阻断高危漏洞；第三步用 Cosign 给镜像签名，签名直接作为 OCI Artifact 伴随镜像存进仓库；到了第四步准入阶段，由 Kyverno 的 verifyImages 校验签名合法性，并且高敏业务推荐锁定不可变的 @sha256 镜像摘要替代可变标签；最后在第五步运行阶段，靠只读根、seccomp 再叠一层基于 eBPF 的 Falco，一旦容器里异常拉起 /bin/sh 或者偷读 /etc/shadow，立刻触发实时告警。接下来我们把目光拉回准入控制，看看 v1.38 怎么用原生 CEL 引擎把组织级策略直接做进 API Server 内核。",

  "slide-16":
    "PSA 只管 Pod 安全。如果要落地“禁 latest 标签”“镜像必须来自内网 Harbor”“必填 memory limits”，过去只能部署外部 Webhook（Kyverno 或 OPA）。但外部 Webhook 有三大痛点：跨网络调外部策略 Pod 延迟高；要运维 TLS 证书和 caBundle；最致命的是配了 failurePolicy 为 Fail 后，一旦策略 Pod 挂掉且忘了排除 kube-system，连重建自己都会被拦截，整个控制面直接陷入死锁！\n\n因此 Kubernetes 推出原生 ValidatingAdmissionPolicy（v1.30 GA，v1.38 标配）。它沿用“规则与绑定分离”架构：Policy 用简洁无副作用的 CEL 表达式写规则，支持 matchConditions 精准豁免和 paramKind 传参；PolicyBinding 定生效范围与 Deny、Warn、Audit 动作，直接在 kube-apiserver 进程内存中毫秒级求值，零网络跳转、零证书运维、彻底告别死锁。\n\n分享两个我们 2026 年 12 月在 GCP v1.38 集群实测踩出来的避坑点：第一，刚 apply 完 PolicyBinding 后需等一到两秒缓存同步才会生效；第二，仅匹配 deployments 限制副本数时，kubectl scale 会走 deployments/scale 子资源从而直接绕过校验！生产上封堵扩容超限，务必把 deployments/scale 子资源一并纳管。下一页看三方选型对比。",

  "slide-17":
    "现在大家手里同时握着内置 PSA、原生 ValidatingAdmissionPolicy（CEL）和第三方 Webhook（Kyverno 或 OPA Gatekeeper）三把利器，生产上到底该怎么搭配才不重叠、不过度设计？大家看下面的三层金字塔选型逻辑，非常清晰。\n\n第一层是必开的内置 PSA，锁死 v1.38 版本标签，零成本守住 baseline 和 restricted 的 Pod 安全底线。第二层是优先采用的原生 CEL 策略，凡是纯校验类的组织红线——比如禁止 latest 镜像、限制私有仓库前缀、强制填写资源 limits 或命名规范，一律优先用 ValidatingAdmissionPolicy，性能最好、运维负担为零。\n\n那什么时候才需要引入第三层的 Kyverno 或 OPA Gatekeeper 呢？记住三大不可替代的场景：第一，需要 Mutate 自动改写字段或者自动 Generate 派生资源，比如“每新建一个 Namespace 自动生成一套默认拒绝的 NetworkPolicy”，虽然社区也在推进原生 MutatingAdmissionPolicy，但目前复杂修改和生成仍首选 Kyverno；第二，需要跨网络查外部数据，比如前面说的校验 Cosign 镜像签名；第三，需要全局合规报告 PolicyReport 或跨云统一复用 Rego 策略库。一句话总结：Pod 底线用 PSA，纯校验首选 CEL，复杂变更与验签再上 Kyverno 或 OPA。",

  "slide-18":
    "我们用一页把第 12 章的整条安全链快速复盘一遍。在入口闸门这一层，牢记请求必须严格走“先 Mutating 变更、再 Schema 校验、最后 Validating 拦截”的流水线。在 Pod 安全基线这一层，PSA 已经彻底取代了被移除的 PSP，生产坚持 audit 和 warn 先行灰度、enforce 显式锁定 v1.38 版本号。在通用策略这一层，纯校验首选进程内毫秒级的原生 CEL 策略，需要变更和验签再叠加 Kyverno 或 OPA。\n\n在容器和供应链这一层，记住 SecurityContext 的黄金加固组合：非 root 加固定 UID、只读根配 emptyDir、drop ALL 能力、禁提权以及 RuntimeDefault seccomp，再往上游把私有仓库凭据、精简镜像扫描、Cosign 签名和 @sha256 摘要锁定连成闭环。课后大家一定要亲手完成实验 09 的 Lab 7、Lab 8，以及推荐的 Lab 13 原生 CEL 策略实操。下一页看几道思考题。",

  "slide-19":
    "最后我们挑两道最容易在生产和 CKA 考场丢分的思考题现场核对一下。先看第二题：为什么生产不能给 PSA 配 enforce-version 等于 latest？因为 latest 会跟着未来集群版本自动演进，一旦升级到 v1.39 收紧了某条规则，老业务在滚动更新或节点故障重建时就会瞬间被拦截，所以必须显式锁定 v1.38。\n\n再看第五题：命名空间开了 restricted 后，只给官方 nginx:1.27 加上 runAsNonRoot 为 true 会报什么错？会卡在 CreateContainerConfigError，提示镜像默认将以 root 运行。正确解法是切换为 nginx-unprivileged 非特权镜像监听 8080 端口并挂可写 emptyDir，绝不能为了省事把整个命名空间降级为 privileged。\n\n到此为止，第 11 章管住了“谁能进集群”，第 12 章管住了“提交的 YAML 和容器安不安全”。下一章第 13 章，我们把视角拉升到整座集群的基础设施底座——三大 CA 证书信任链、etcd 静态加密与 KMS v2 信封加密、kubelet 入口防护和审计天眼。"
};
