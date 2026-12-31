"use strict";

module.exports = {
  "slide-01":
    "欢迎来到第 25 章 2026/2027 CKA 与 CKAD 双证考试指南。其实很多同学临考前总爱满世界找押题密卷，大可不必，前面二十三章教材和配套实验手册，本身就已经是最扎实、最贴近生产和真题的硬核题库。\n\n今天这章我们不再重头讲基础原理，而是聚焦一件最实际的事：怎么把你已经掌握的工程能力，在两小时高压实操环境里稳稳转化为高分通过率。整章紧扣 Kubernetes v1.37 向 v1.38 演进的新版考纲，把 PSI 官方白名单用法、Gateway API 高频大题、Helm 和 CRD 排查、kuberc 提效、CKAD 五大域增量速写卡以及版本避坑清单一次性交给大家。",

  "slide-02":
    "想要一次稳稳拿下新版 CKA，其实就靠这五个核心胜负手。第一，彻底吃透 120 分钟实操规则和 PSI 浏览器四个官方白名单站点，告别盲目死背几百行 YAML 的低效备考方式；第二，精准攻克新版考纲新增并拔高权重的三大热点——Gateway API 三到五道必考题、Helm v4 与 Kustomize 实操，以及 CRD 和 Operator 排查。\n\n第三，按五大域官方权重科学分配精力，牢牢锁住合计占五十五分的故障排查与集群架构基本盘；第四，练就开考两分钟环境初始化的极速肌肉记忆，熟练运用 alias、dry-run、jsonpath、custom-columns、tmux 以及 v1.38 转正的 kuberc；第五，把 v1.37 到 v1.38 的版本陷阱和七大无声扣分项全部排净。牢记最底下那句心法：CKA 是百分百实操考试，会查白名单文档、手快、切对集群、做完即验，这四点直接决定通过率。",

  "slide-03":
    "进入考纲拆解前，我先帮大家纠正一个流传很广的过时误区。不少同学看了老攻略，以为 CKA 是完全断网、必须把所有 YAML 字段一字不差背出来的纯盲考，考前压力大到睡不着觉。\n\n其实新版 PSI 考试环境在远程桌面里内置了允许查阅官方白名单的浏览器，真正让人失分的往往不是背不出字段，而是操作纪律没守好。我们翻到下一页，先把考试参数、白名单域名和远程桌面红线一次摸清。",

  "slide-04":
    "这张表里有四条含金量极高的规则，上考场前必须烂熟于心。第一，两小时做十五到二十道真实集群实操题，六十六分及格、证书有效期两年，报名费里自带一次免费补考和两次难度高于真题的 Killer.sh 模拟；更关键的是自动判分存在部分得分机制，也就是 Partial Credit，哪怕一道复杂大题没做完，把确定能建对的对象先落地也能拿到一半分。\n\n第二，版本目前是 v1.37，而 v1.38 已在 2026 年 12 月 16 日正式发布，Linux Foundation 通常在发版后四到八周内切换，考前务必核对官方 FAQ。第三，盯紧四个官方白名单域名：支持站内搜索的 kubernetes.io/docs、kubernetes.io/blog、helm.sh/docs 和 gateway-api.sigs.k8s.io，加上题面自带的 Quick Reference 链接。查文档有个提速原则：单字段用法先敲本地 kubectl explain，一秒出结果；需要 NetworkPolicy 或 Gateway 完整骨架再去浏览器复制改写。\n\n第四，严守三条桌面铁律：绝不点进外部搜索或 GitHub；SSH 登录节点修完故障必须立刻 exit 退回 base 机，严禁套娃 SSH 也绝对不能重启 base 机；终端里复制粘贴用 Ctrl+Shift+C 和 V，关浏览器标签页用 Ctrl+Alt+W 避免误拦截。",

  "slide-05":
    "规则摸透之后，我们直接杀入新版考纲的核心得分盘。从 2025 年改版延续到 2026、2027 年的新大纲，最大变化是把三大云原生主流实践拉到了高频实操区：Gateway API 一跃成为三到五道题的重头戏，Helm v4、Kustomize 和 CRD/Operator 排查也都频繁亮相。\n\n同时大家看清五大域的权重分布：域五故障排查独占三十分、域一集群架构占二十五分、域三服务网络占二十分，这三块加起来高达七十五分。备考最后冲刺阶段，时间投入一定要严格向高权重域倾斜。我们先攻克增量榜第一名——Gateway API。",

  "slide-06":
    "随着社区 ingress-nginx 在 2026 年 3 月 24 日归档退役，Gateway API 成了新版 CKA 当之无愧的拿分重镇，考场上看到 Gateway API 题千万别慌，记住这四层骨架就行：集群级的 GatewayClass 选定控制器，运维建 Gateway 配端口、域名、TLS 证书和 allowedRoutes 边界，业务建 HTTPRoute 写主机名、路径和金丝雀权重分流，一旦跨命名空间引用 Service 或 TLS Secret，必须在被引用目标资源所在的命名空间建好 ReferenceGrant。\n\n左侧这套九十比十的权重分流骨架是考场高频真题，动手时盯紧三个极易踩错的细节：第一，先敲 kubectl get gatewayclass 抄准类名；第二，HTTPRoute 跨命名空间绑定 Gateway 时，parentRefs 里必须显式写出 namespace；第三，路径前缀类型拼写是 PathPrefix，千万别写成老 Ingress 里的 Prefix。\n\n遇到路由不生效立刻 describe，死盯两个状态条件：Accepted 为 False 优先查 parentRefs 名字命名空间、hostname 是否冲突和 Gateway 的 allowedRoutes 限制；ResolvedRefs 为 False 优先查后端 Service 端口拼写以及是否漏建 ReferenceGrant。忘了格式直接去白名单 gateway-api.sigs.k8s.io 复制模板修改。",

  "slide-07":
    "拿下 Gateway API 后，我们再看另外两大新版增量送分项。左侧 Helm 和 Kustomize 的考场套路非常稳定：一种是让你指定版本号、导出默认 values 或用指定 values 文件把 Chart 装进目标命名空间，或者升级失败后做回滚；另一种很常见，要求只渲染模板导出到指定 YAML 文件而不要实际安装，这种题用 helm template 加上 --namespace 重定向输出就行，拿不准参数名先用 helm show values 导出来看。\n\n考场碰到 Helm 题第一件事务必先跑 helm version 确认是 v3 还是 v4！Helm v4 已经把 --atomic 和 --force 重命名为 --rollback-on-failure 和 --force-replace，登录 OCI 仓也只认纯域名，忘了子命令直接查白名单 helm.sh/docs。Kustomize 更省心，kubectl 原生内置 -k，先 kubectl kustomize 预览无误再 apply -k。\n\n右侧 CRD 和 Operator 排查同样好拿分，常见考法是筛选出某组件的所有 CRD、用 kubectl explain 加 --recursive 把字段说明重定向存进考题指定文件，或者排查某个自定义资源卡住不生效的原因——按 get crd、describe 看 status 和 events、再找控制器 Pod 看 logs 四步走，十拿九稳。",

  "slide-08":
    "接下来我们用三页表格把五大考纲域的必拿分清单逐一过筛。域一占二十五分，是稳住总分的压舱石，里面藏着两道几乎逢考必出的大题。第一道是 etcd 快照备份与恢复：备份时牢记 ETCDCTL_API=3，endpoints 和三张证书路径忘了不用硬背，直接看 /etc/kubernetes/manifests/etcd.yaml 抄下来就行；恢复时先临时移走 apiserver 和 etcd 清单停掉静态 Pod，执行 snapshot restore 指定新的 data-dir，再改 etcd.yaml 的 hostPath 挂载路径并核对目录属主权限，放回清单等 kubelet 拉起后一定用 kubectl get nodes 和 pods 实测验证。\n\n第二道是 kubeadm 集群升级，应对 v1.37 到 v1.38 升级，严格按控制面先 cordon、drain，升完 kubeadm 跑 upgrade plan 和 apply，再升 kubelet、kubectl 并 uncordon，最后逐台升级 Worker 节点的节奏走，切忌跳步。再加上 RBAC 用命令行建 Role、RoleBinding 后立刻用 auth can-i --as 验权，以及证书续期和 Helm/CRD 实操，域一的分数非常稳当。",

  "slide-09":
    "域二和域三加起来占三十五分，都是手熟就能快速秒杀的实操题。左侧域二占十五分，重点盯住 v1.38 的新特性和常青考点：原生 Sidecar 已经完全稳定，写法就是在 initContainers 里加上 restartPolicy: Always，这样它能早于主容器启动并伴随常驻；Deployment 滚动更新与回滚、DaemonSet、StatefulSet、Job 和 CronJob 练熟骨架；HPA 切记用新参数 --cpu=60%，并且了解 v1.38 正式转正的原地垂直扩缩能力；ConfigMap 挂载避开 subPath 不热更新的暗坑，调度题则常考节点亲和、污点容忍和 PDB。\n\n右侧域三占二十分，核心战场除了刚才讲透的三到五道 Gateway API，还要练熟 Service 四种类型与 EndpointSlice 后端排查、存量 Ingress 迁移、CoreDNS 跨命名空间全限定域名解析，以及考场高频的 NetworkPolicy——写 NetworkPolicy 一定要把入站出站的 AND 与 OR 规则和 DNS 放行练成条件反射。",

  "slide-10":
    "再看左侧占比十分的域四存储和右侧占比高达三十分的决胜域五故障排查。域四题型非常规整：静态绑定盯住 PV 和 PVC 的容量、访问模式与 storageClassName 精准匹配；动态供应看清默认 StorageClass 注解和 WaitForFirstConsumer 延迟绑定——千万别看到延迟绑定的 PVC 停在 Pending 就误以为出故障了，它只是在等第一个使用它的 Pod 调度落地；还有 allowVolumeExpansion 卷扩容和 VolumeSnapshot。\n\n右侧域五占整整三十分，是 CKA 含金量最高的第一大域！考场遇上故障题绝不要瞎猜，直接祭出第 20 章的排障三板斧和分层决策树：Pod 异常看 describe 的 Events，CrashLoopBackOff 看 logs --previous 和退出码 137 或 143；碰到没有 shell 的精简镜像用 kubectl debug 挂临时容器；节点 NotReady 立刻 SSH 上去查 systemctl status kubelet、containerd 和 journalctl 日志；控制面 6443 失联连 kubectl 都连不上时，上 Master 用 crictl ps -a 查容器、去 /var/log/pods 看日志并修正 /etc/kubernetes/manifests 下拼错参数的静态 Pod 清单。\n\n记住这个分数真相：域五三十加域一二十五等于五十五分，把实验 20 排障和实验 03、18 的集群维护练到闭眼敲，通过就稳了一大半。",

  "slide-11":
    "知识点全装进脑子里之后，考场真正拉开差距的分水岭就是速度。120 分钟要做十五到二十道真实集群实操题，算下来每题平均只有六七分钟，中间还要来回切换集群上下文、查文档、改 YAML 和做状态验证。如果每道题都从第一行 apiVersion 纯手敲，哪怕全都会做也很容易超时交白卷。\n\n熟练用好工具链后，一道原本要十分钟的部署题两分钟就能漂亮收工，省下来的宝贵时间全留给高权重排障大题。接下来这一节，我把考场上能帮你把两小时榨出三小时效率的三套硬核提速武器交给大家。",

  "slide-12":
    "开考进终端别急着做第一题，先花九十秒把第一块这几行初始化敲进去：配好 k 别名，定义环境变量 do 存着 --dry-run=client -o yaml，再配环境变量 now 存着强制零等待删除参数，然后把两空格自动展开缩进和行号写进 ~/.vimrc，后面十几道题写 YAML 再也不会被 Tab 缩进坑到。\n\n第二块顺带帮大家了解 Kubernetes v1.38 正式转正为 GA 的官方标准偏好配置 ~/.kube/kuberc，它用声明式 Preference 文件就能统一配置自定义短别名和子命令默认参数，比如让 delete 默认开启交互确认防误删，告别脆弱的 shell 包装脚本，在支持 v1.38 的集群里非常顺手。\n\n第三块是提速核心铁律：严禁从零手写 YAML！Deployment、Pod、Job、CronJob、Service 和 RBAC 全靠 dry-run 一秒导出骨架再微调。遇到按节点提取 IP、按重启次数排序 Pod 这类提取题，记不住复杂 jsonpath 就优先用 custom-columns，直观又不容易写错，拿不准字段名先导出 json 用 jq 扫一眼。最后强烈推荐开 tmux 左右分屏，Ctrl+b 按百分号一分为二，左屏查日志验证，右屏用 Vim 改清单，效率翻倍。",

  "slide-13":
    "手速提上去了，更要靠稳健的时间纪律防止在一道偏题上全盘崩掉。120 分钟的黄金配比记住三段：前两分钟初始化环境；接着七十到九十分钟第一轮横扫所有高把握和高权重题，每题尽量压在六七分钟以内——这里立一条救命止损线：任何一道题卡壳满五分钟还没有清晰思路，立刻打 Flag 标记果断跳过！千万别为了死磕一道四分偏题烧掉二十分钟，把后面两道八分送分大题耽误了；第二轮集中攻坚标记题，最后务必留出十五分钟做终盘复查。\n\n做题时养成“做完即验”的习惯：建负载类看 Running 和 Ready，建 Gateway 类 describe 确认 Accepted 和 ResolvedRefs 全为 True，要求输出文本文件的务必 cat 复查路径、内容非空且没有多出表头。\n\n最下面三条动作必须练成肌肉记忆：每道题第一行永远先敲题目给的 kubectl config use-context，紧接着 kubectl get nodes 确认切对集群且状态健康——答错集群直接整题零分，这是考场最冤的失分；需要 SSH 进节点操作时，做完第一时间 exit 退回 base 机，严禁多层嵌套 SSH。",

  "slide-14":
    "很多有着三五年线上运维经验的老手，反而容易在 CKA 考场上意外翻车。复盘下来，栽跟头的原因高度一致：一是沿用了两三年前陈旧博客里早已被弃用或改名的命令参数，二是踩中了最可怕的“无声扣分项”——终端完全不报红错，apply 甚至清清楚楚提示 created，结果交卷后评分脚本悄悄判了零分。\n\n最后一节我们先把这些 v1.37 到 v1.38 的版本暗雷和七大隐形雷区一次性排干净，再送给大家一份清晰可落地的四到六周备考冲刺路线图和考前二十四小时检查清单。",

  "slide-15":
    "对照这张表格，把脑子里陈旧的命令行和生态习惯彻底清洗一遍。第一，kubectl exec 进容器必须加双横线分隔命令，缺了会报参数解析告警甚至失败；第二，kubectl autoscale 的 --cpu-percent 已经弃用，新版统一用 --cpu=60%；第三，kubectl run 现在只建裸 Pod，不再支持建 Deployment，也不再支持 --requests 或 --limits，需要配资源先 dry-run 导出 YAML 再补。\n\n第四，v1.24 以后不再默认给 ServiceAccount 自动建长期 Token Secret，拿令牌直接敲 kubectl create token；第五，v1.38 的 kubectl 流式命令如 exec 和 port-forward 默认且强制使用 WebSockets 替代 SPDY，遇到代理转发问题要认准 Upgrade 头；第六，社区 ingress-nginx 已于 2026 年 3 月 24 日退役，新题和新建架构全面拥抱 Gateway API；第七，Helm v4 把 --atomic 和 --force 改名为 --rollback-on-failure 和 --force-replace，登录 OCI 也不许带 https://。\n\n考场记住一条万能自救法：只要终端报 unknown flag，别慌也别凭记忆硬猜，立刻敲子命令加 --help 或 helm version，十秒就能看到准确写法。",

  "slide-16":
    "参数写错终端还会弹红字提醒你，真正要命的是这七个静默零分的无声扣分项，全是从真实学员和实验排障血泪史里攒出来的。第一，Service 或 Deployment 的 selector 跟 Pod 标签拼差了一个字母，EndpointSlice 地址为空，流量全断；第二，忘了加 -n 参数，资源悄悄建进了 default 命名空间，评分器去目标命名空间一查直接零分。\n\n第三，手写 RBAC 时把 Pod、Service、Secret 这些核心资源组的 apiGroups 错写成 core 或 v1，正确写法必须是空字符串；第四，没审清题目要单命名空间还是全集群作用域，把 RoleBinding 和 ClusterRoleBinding 混用；第五，NetworkPolicy 多打了一个短横线，把同一项下的 namespaceSelector 和 podSelector 拆成两项，逻辑从收紧的 AND 瞬间变成放宽的 OR，或者开 Egress 漏放行 53 端口导致 DNS 瘫痪。\n\n第六，集群存在默认 StorageClass 时，题目要求静态绑定指定 PV，如果 PVC 里忘写 storageClassName 为空字符串，就会被默认类截胡走动态供应卡在 Pending；第七，Gateway API 跨命名空间引用 Service 或 TLS Secret 漏配 ReferenceGrant，路由静默报 RefNotPermitted。最后十五分钟复查时把这七条挨个过一遍，经常能直接挽回十五分以上。",

  "slide-17":
    "前面十六页把 CKA 讲透了，从这一页开始，我们无缝切换到 CKAD 专项冲刺。很多同学以为考完 CKA 再考 CKAD 要把知识体系推倒重来，其实完全不用！对照 CNCF 官方 v1.37 CKAD 考纲，五大能力域合计 24 项考点，权重分布非常均衡：域 4 应用环境、配置与安全最高，占 25%，域 1 应用设计与构建、域 2 应用部署、域 5 服务与网络各占 20%，域 3 可观测性与维护占 15%。\n\n真正和 CKA 拉开差异的增量其实就六块，我帮大家把对应实验直接挂在下方绿条里了：实验 01 的 Dockerfile 构建与 OCI 归档导出、实验 04 的 Ambassador 与 Adapter 多容器模式、实验 05 的原生蓝绿与金丝雀发布、实验 10 的 Traefik Ingress 加 TLS 规则、实验 18 的 API 弃用迁移，以及实验 22 的 CRD 与 Operator 查询。把这六个增量实验刷熟，你的 CKAD 知识版图就 100% 闭合了。",

  "slide-18":
    "这张双证对照图，是我给所有想冲刺双证同学最实在的省时地图。中间绿色那块共同底座——工作负载、ConfigMap/Secret、PV/PVC、Service/CoreDNS/NetworkPolicy、RBAC/SA、探针日志、Helm/Kustomize 和 CRD 查询——足足覆盖了两门考试 75% 到 80% 的核心内容。\n\n两侧分别是两张证书的独有侧重点：CKA 站在运维和 SRE 视角，重在 kubeadm 升级、etcd 备份恢复、控制面和节点排障、HA 证书以及 Gateway API 大比重迁移，答题节奏是“重排查、防陷落”，大题给足 8 到 12 分钟，卡 5 分钟立刻跳过；CKAD 站在开发和 DevOps 视角，不考 etcd 恢复和控制面静态 Pod，而是高频考镜像构建、多容器协作、原生发布策略、API 弃用迁移、Capabilities 和 Ingress 速写，节奏是“拼手速、零手误”，平均每题只有 6 到 7 分钟，dry-run 熟练度直接决定能不能做完。有运维底子的先考 CKA，再花两三周补六块增量拿下 CKAD；零基础或开发背景可以先考 CKAD 建立手感，再回头补 kubeadm 和 etcd 拿下 CKA。",

  "slide-19":
    "这一页是可以直接截屏当考场前夜背诵卡的八张 CKAD 高频速写卡。第一张是镜像构建与 OCI tar 导出，咱们主线用 nerdctl build 和 nerdctl save，并对照 docker 等价命令，导进节点 k8s.io 命名空间时记得把拉取策略设为 Never；第二张是 Job 与 CronJob，生成骨架后必补 completions、parallelism、backoffLimit、concurrencyPolicy，牢记 Job 的 restartPolicy 只能写 Never 或 OnFailure。\n\n第三张是多容器协作，Sidecar 和 Adapter 共享 emptyDir 日志卷，两容器挂载路径可以不同，而 Ambassador 走 localhost 回环代理；第四张是原生蓝绿和金丝雀，蓝绿用 patch service selector 原子切 version 标签，金丝雀去掉 version 只留 app 标签，靠 4 比 1 副本比例分流；第五张是 API 弃用迁移，Ingress 认准 networking.k8s.io/v1 并必写 pathType，CronJob 认准 batch/v1；第六张是 CRD 查询与 explain 递归导出；第七张是 SecurityContext，一定记得关掉不必要的 automountServiceAccountToken，而且 capabilities 只能写在容器级，写到 Pod 级直接报错；第八张是 Ingress 速写命令 kubectl create ingress，先 get ingressclass 抄准类名——记住社区 ingress-nginx 已经退役，我们实验用 Traefik，考场审题一定要分清要的是 Ingress 还是 Gateway API！",

  "slide-20":
    "知道了考什么、怎么提速、怎么排雷，最后用四到六周按这三个阶段冲刺就能稳稳拿下双证。第一到第二周夯实底座，通读教材第 1 到第 23 章，把实验 01 到 23 的必做 Lab 亲手敲通，重点打通镜像构建、装集群、Pod 与控制器、Gateway API/Ingress 和排障，顺手整理自己的高频命令速查笔记。\n\n第三到第四周进入按域掐表重刷，对照 CKA 和 CKAD 权重反复练实验 20 故障排查、实验 18 的 etcd 恢复、升级与 API 迁移、实验 21 与 22 的 Helm、Kustomize 和 CRD、实验 10 的 Gateway API、Ingress TLS 与 NetworkPolicy，再巩固实验 12 和 13 的 RBAC 与 PSA。第五到第六周进入全真模拟冲刺，把官方赠送的两次 Killer.sh 模拟严格按两小时倒计时刷完——它在难度上明显高于真题，能稳拿 65 分以上上真考场就很稳，再脱稿跑通实验 23 WordPress 全链路加安全合规验收。\n\n考前 24 小时别忘跑通 PSI 浏览器兼容性检测，关掉 VPN 和副屏，备好有效证件并清理桌面。只要你能不看笔记十分钟内拿下 kubeadm 升级、etcd 恢复和 HTTPRoute/Ingress 排障，报名上场双证稳过。",

  "slide-21":
    "我们来为第 25 章 CKA 与 CKAD 双证考试指南做一次收束。规则上用好四个官方白名单并守牢切 context 与非嵌套 SSH 红线；CKA 核心死磕占 55% 的排障与集群架构，重点拿下 Gateway API、etcd 备份恢复、kubeadm 升级与 CRD 排查；CKAD 则依托 75% 到 80% 的共同底座，定向补齐镜像构建与导出、多容器模式、原生蓝绿金丝雀、API 迁移、Capabilities 与 Ingress 这六块增量。\n\n工具上靠开考两分钟初始化、dry-run 骨架、custom-columns 和 tmux 拉开效率差距，同时踩准 v1.38 语法演进、排净七大无声扣分雷区。到这一章为止，CKA 与 CKAD 双证路线已经全部贯通；下一章我们迎来全书最后一站——第 26 章 CKS 安全专家考试指南与攻防速查，完成三证合一的最后一跃！",

  "slide-22":
    "最后留这六道双证终极自测题，我们快速口头对一遍要点。第一题，每题开考前最先做的两个动作是切 context 加 get nodes 验证，四个白名单域名分别是 kubernetes.io/docs、kubernetes.io/blog、helm.sh/docs 和 gateway-api.sigs.k8s.io；第二题，HTTPRoute 的 Accepted 为 False 优先查 parentRefs 和 allowedRoutes，ResolvedRefs 为 False 优先查 Service 端口和跨命名空间 ReferenceGrant。\n\n第三题，CKA 偏重排障防陷落、CKAD 偏重手速零手误，CKAD 独有的六块增量包括镜像构建与导出、Ambassador/Adapter 多容器、原生蓝绿金丝雀、API 弃用迁移、应用级 SecurityContext/Capabilities 和 Ingress 速写；第四题，用 nerdctl build 打标、nerdctl save 导出 tar 归档，再通过 ctr -n k8s.io images import 导入；第五题，etcd 恢复紧盯停静态 Pod、restore 指定新 data-dir、改挂载路径并核对权限，蓝绿切换靠 patch svc selector 改 version 标签；第六题，v1.37/v1.38 与 Helm v4 六大关键差异包括 exec 双横线、autoscale --cpu、create token、WebSockets 强制、ingress-nginx 退役与 Helm v4 参数重命名。\n\n全部参考答案都在教材 textbook/ch25-cka-ckad-exam-guide.md 末尾。大家闭卷检验一遍，我们下一章第 26 章 CKS 见！"
};
