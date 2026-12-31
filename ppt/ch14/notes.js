"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到安全篇的收官之作——第 14 章《集群安全加固》。前两章我们分别把“谁能进集群”和“容器跑得安不安全”锁紧了，但大家想一想：哪怕你每个 Pod 都跑在 restricted 级别下，只要控制面 CA 私钥被拷走了、etcd 落盘还是明文、或者工作节点上的 kubelet 10250 端口门户大开，攻击者依然可以绕过所有业务防线直接端掉整座集群。\n\n还有个一线运维圈的经典惨案：不少团队的集群平平安安跑满 365 天，结果第 366 天凌晨突然 kubectl 全部失联、业务无法扩容自愈，罪魁祸首就是默认一年期的证书到期了。这一章我们把视角拉升到集群基础设施底座，彻底打通三大 CA 信任链、KMS v2 信封加密、kubelet 防护、审计天眼与 CIS 加固基线。我们翻到下一页看学习目标。",

  "slide-02":
    "屏幕上的六条学习目标，我们依然把它梳理成三条特别好记的安全主线。第一条是证书线，要能自己画出三大 CA 信任链，搞懂为什么证书过期等于集群瘫痪，并熟练掌握证书过期检查、一键续期以及续期后的收尾操作。\n\n第二条是数据线，彻底抛弃“base64 等于加密”的错觉，弄懂 etcd 静态加密的底层配置机制，以及生产级 KMS v2 信封加密里 DEK 和 KEK 是怎么配合的。第三条是节点与合规线，把 kubelet 10250 端口的 Webhook 委托机制、API Server 审计日志的四阶段四级别，还有 CIS Benchmark 核查清单串成完整的纵深防御体系。待会儿实验 14 的 Lab 1 会带大家亲手把证书续期、etcd 静态加密和 kubelet 核查全部做一遍。我们马上进入 13.1 节。",

  "slide-03":
    "第 2 章我们讲过，控制面和数据面所有组件都围绕着 kube-apiserver 走双向 TLS 通信，彼此凭什么相信对方不是冒充的中间人？靠的就是第 3 章 kubeadm init 自动生成的那套 PKI 信任根。\n\n进入底座安全，我送给大家一句总纲口诀，待会儿整章内容都围绕这四句话展开：网络隔离让攻击者够不着、RBAC 让越权者拿不到、证书与加密让偷走也解不开、审计让出事一定查得到。回到本章具体落地，就是证书保通信、加密保落盘、kubelet 保入口。我们翻到下一页，看最核心的三大独立 CA 信任链架构图。",

  "slide-04":
    "很多同学第一次打开控制面的 /etc/kubernetes/pki 目录时都很纳闷：为什么 kubeadm 非要折腾出三套独立的 CA，而不是一套根证书一把梭呢？这就是架构设计的精妙所在——职责隔离、收敛爆炸半径。\n\n大家看图里的三栏：第一栏是集群主 CA，也就是 ca.crt 和 ca.key，负责签发 apiserver 对外证书、apiserver 连 kubelet 的客户端证书，以及 admin.conf 等控制面身份证书；第二栏是独立的 etcd 专属 CA，专管 etcd 2379 客户端端口和 2380 节点间 Raft 同步的双向认证，把核心状态存储层的信任域彻底隔开，防止普通集群签发权限越界直连 etcd；第三栏是聚合代理 CA，专门保护 metrics-server 这类扩展聚合 API 的代理转发。另外特别注意绿色框里的 sa.pub 和 sa.key，它不是 X.509 证书，而是用来签发和验签 ServiceAccount JWT Token 的非对称密钥对。\n\n记住两组关键数字：三大根 CA 默认有效期 10 年，下面签出的叶子证书默认只有 1 年。而 ca.key、etcd/ca.key 和 sa.key 是整座集群最核心的“玉玺”，文件权限必须锁死 600，加密异地备份，严禁放到工作节点或者提交进 Git 仓库。下一页我们把目录里的具体证书文件逐一认清楚。",

  "slide-05":
    "看这张组件证书清单，大家按“谁做服务端、谁做客户端”的方向去记，一点都不会乱。对外提供 HTTPS 服务的亮 server 证，比如 apiserver.crt 用来向 kubectl 和所有组件证明“我就是正牌 API Server”，etcd/server.crt 用来守护 2379 端口；主动去连别人的亮 client 证，注意 kube-apiserver 既是服务端又是客户端，所以它手里同时握着连 kubelet 的 apiserver-kubelet-client.crt 和连 etcd 的 apiserver-etcd-client.crt。\n\n顺便教大家一招生产排障高频必杀技：有时候我们给高可用控制面新加了一个负载均衡 VIP 或者外网域名，kubectl 一连立刻报错 x509: certificate is valid for 某某 IP, not 某某域名。这时候别瞎猜，直接在控制面敲一句 openssl x509 -in /etc/kubernetes/pki/apiserver.crt -noout -dates -ext subjectAltName，证书的起止时间和 SAN 备用域名 IP 列表一目了然，补齐 certSANs 重签就能秒修。明白了谁拿哪张证，我们翻到下一页看为什么证书过期等于集群瘫痪。",

  "slide-06":
    "为什么说在 Kubernetes 里证书过期就等于集群瘫痪？因为整个集群组件之间默认采用的是双向 TLS，也就是 mTLS——不仅客户端要验证服务端证书，服务端也要反向验证客户端证书，而且所有叶子证书默认一年就过期。\n\n一旦某张核心证书过了截止日期，对端校验立刻报错 x509: certificate has expired 并掐断连接。如果是 apiserver.crt 过期，kubectl、controller-manager、scheduler 还有所有节点的 kubelet 会在同一秒集体失联！虽然节点上正在跑的业务容器短时间内可能还在扛流量，但整座集群彻底丧失管控能力，没法扩容、没法自愈、也没法发版；如果是 etcd 的 server 或 peer 证书过期，Raft 心跳直接断开，集群瞬间不可写甚至不可用；如果是某台工作节点的 kubelet 证书过期，那台节点就会掉成 NotReady，exec 和 logs 全部中断。\n\n所以证书续期在生产里绝对不是“出了事再处理的可选项”，而是铁打的例行运维。行业标准做法是把证书剩余天数纳入 Prometheus 监控告警，只要剩余时间小于 90 天，就排进维护窗口稳妥续期。下一页看标准续期流程。",

  "slide-07":
    "排查和续期在 kubeadm 集群里其实非常标准。第一步跑 kubeadm certs check-expiration，它会把每一张组件证书和 kubeconfig 的到期时间、剩余天数清清楚楚列成一张表。确认需要续期后，在控制面节点执行 kubeadm certs renew all，一秒钟就把所有叶子证书顺延一年。\n\n但这里有三个新手极易踩中的收尾坑，大家一定要听仔细：第一，证书文件更新在磁盘上了，但正在运行的 kube-apiserver、controller-manager 和 scheduler 内存里加载的还是旧证书，必须确认这些控制面静态 Pod 重载生效，必要时通过移出再移回 manifest 文件或用 crictl 重启对应容器触发加载；第二，高可用三主集群必须在每一台控制面节点上分别执行续期，绝不能只续一台；第三，用户早就拷贝到家目录 ~/.kube/config 里的旧客户端证书不会跟着自动刷新，务必按需运行 kubeadm init phase kubeconfig admin 重新生成并覆盖过去，否则你敲 kubectl 照样报过期！至于工作节点上的 kubelet，现代集群默认开启了 rotateCertificates 自动轮换，省心很多，实验 14 Lab 1 我们会亲手验证。",

  "slide-08":
    "这一页前半段帮大家把第 12 章和今天的内容串起来：大家回头看自己 ~/.kube/config 里的 client-certificate-data，把那段 base64 解码后塞进 openssl x509 查一下，就能看到它的有效期和 Subject——我们在第 12 章给 train 签发的客户端证书，和今天讲的控制面组件证书，底层走的是完全同一套 X.509 CA 信任链。\n\n后半段是金融和等保三级场景的常见合规要求。其实 Go 语言默认的 TLS 套件已经足够安全，主动淘汰了弱加密算法，但过合规审计时，安全评测机构往往要求你在配置里显式锁死协议底线和白名单密码套件，比如给 kube-apiserver 加上 --tls-min-version 等于 VersionTLS12 甚至 VersionTLS13，并指定 ECDHE 加 AES-GCM 强套件。\n\n顺便提前给大家打一针防翻车预防针：不管改 TLS 参数、静态加密还是后面的审计日志，都要直接编辑 /etc/kubernetes/manifests/kube-apiserver.yaml。动手前一定要把原文件备份到 /tmp 目录，千万别顺手把备份文件留在 manifests 目录里！因为 kubelet 会扫描该目录下所有文件，留下备份文件会导致它同时拉起两个互相抢端口的 apiserver 静态 Pod。证书线我们彻底讲透了，接下来切入第二条主线——etcd 数据安全。",

  "slide-09":
    "讲到 etcd 安全，很多刚入行的同学会说：“咱们第 3 章装集群的时候，etcd 不是已经开了全链路 TLS 吗，那应该很安全了吧？”\n\n大家千万别被“传输加密”麻痹了！网络上传输的时候确实没有明文，但数据一写进 etcd 的底层磁盘文件里，Secret 默认可是完完全全的明文！不仅磁盘如此，你每天定时备份出来的 etcd 快照文件里，也同样躺着整座集群的明文数据库密码和云厂商密钥。所以 etcd 安全必须同时守住通信、落盘和备份三条线。我们翻到下一页逐层拆解。",

  "slide-10":
    "大家看上半区，传输层方面 kubeadm 默认把 2379 客户端端口和 2380 节点间 Raft 同步端口全部锁成了双向 mTLS，apiserver 拿着 apiserver-etcd-client 证书连 2379，etcd 节点之间互验 peer 证书同步日志，所以想在机房内网抓包窃听基本不可能。\n\n真正的致命软肋在下半区的落盘与备份。第 8 章我就反复强调过：Secret 里的 base64 只是格式编码，压根不是加密！我曾帮一家客户做安全演练，在没开静态加密的集群里拷走一份 etcd.db 快照文件，不用任何集群权限，直接用 strings 命令一搜，生产数据库 root 密码、Redis 密钥全都在终端里明晃晃地滚了出来。\n\n所以记住两条数据底线：第一，宿主机的 /var/lib/etcd 数据目录权限必须锁死为 700 且属主为 etcd，防止普通宿主机用户偷窥底层 BoltDB 文件；第二，备份出来的快照文件等同于最高机密资产，必须加密、异地存放并严格管控访问权限。而要从根上实现“落盘即密文”，必须请出下一页的 EncryptionConfiguration。",

  "slide-11":
    "要让 etcd 落盘即密文，靠的是给 kube-apiserver 挂上 --encryption-provider-config 参数，指向一份 EncryptionConfiguration 配置文件。写数据时 apiserver 在落盘前自动加密，读数据时自动解密，对上层所有业务 Pod 和 kubectl 完全透明。\n\n这里最核心的机制就是 providers 列表的顺序语义：系统永远用排在第一位的 provider 加密所有新写入的数据；读取时则从上往下依次尝试解密。因此 aescbc 放第一，负责加密新写的 Secret；而 identity 这个明文读取器必须放最后，用来兜底读取启用加密之前存量未加密的老 Secret。如果错把 identity 放到第一位，加密就彻底失效了。\n\n给大家讲一个血淋淋的真实生产故障：有位工程师给存量集群上静态加密时，觉得“我都要加密了还要明文干嘛”，顺手把末尾的 identity 给删掉了。配置一挂上，几秒钟内整个集群断连，用 crictl logs 查 apiserver 满屏报错 unable to transform key，no matching key was found！因为存量 kube-system 里全是未加密的老 Secret，没了 identity 兜底，apiserver 强行拿 AES 去解直接崩溃，所有核心控制器全线瘫痪。记住铁律：上线加密必留末尾 identity；本地 aescbc 轮换密钥也必须走“四步法”——先加新密钥 key2 放第一位、保留旧密钥 key1 放第二位，逐台重载 apiserver，再全量重写所有 Secret，用 etcdctl 确认没有旧前缀残留后才能安全下线 key1！下一页我们看怎么亲手验证加密真正生效了。",

  "slide-12":
    "改完配置之后，千万别只敲一句 kubectl get secret 看到能正常返回就以为万事大吉了，因为 apiserver 已经帮你自动解密了，从 kubectl 视角根本看不出底层到底加没加密！\n\n真正的验收标准是绕过 apiserver，直接用 etcdctl 去读 etcd 里的原始键值。如果返回结果开头赫然出现 k8s:enc:aescbc:v1:key1: 后面跟着一串乱码密文，而同时敲 kubectl get secret 依然能正常读出明文，这才证明静态加密百分之百落盘生效了！另外别忘了，开启静态加密只管以后新写入的数据，存量老 Secret 必须执行一次全量重写命令 kubectl get secrets --all-namespaces -o json | kubectl replace -f -，把它们平滑刷写成密文。\n\n顺带分享一个实验 14 Lab 1 实测的小技巧：kubeadm 宿主机默认不装 etcdctl，但因为 etcd 静态 Pod 跑在 hostNetwork 模式下，直接用 kubectl -n kube-system exec 进 etcd 容器里连 127.0.0.1:2379 查原始数据最方便。不过讲到这儿，细心的同学一定看出了本地 aescbc 的硬伤：那把 32 字节的密钥明文就躺在控制面磁盘文件里，万一控制面磁盘被黑客拖走，密文照样被解开，而且手工轮换极其容易出错。企业生产怎么根治这个痛点？看下一页的 KMS v2 信封加密。",

  "slide-13":
    "在公有云和金融合规生产环境里，绝对首选的就是 KMS v2 信封加密，它在 v1.29 正式 GA，到了 v1.38 是绝对标准——注意旧版 KMS v1 已经弃用移除，新配置一律写 apiVersion 为 v2。\n\n大家顺着顶部四步架构图，把信封加密里 DEK 和 KEK 的绝妙分工彻底看懂。写入 Secret 时，第一步，kube-apiserver 在自己内存里随机生成一把本地数据加密密钥 DEK，直接用它把体积较大的 Secret 数据体加密掉；第二步，apiserver 只把这把极短的 DEK 通过本地 Unix Socket 的 gRPC 接口发给 KMS v2 插件；第三步，插件调用云端 KMS 或硬件安全模块 HSM，用永远不离开硬件边界的主密钥 KEK 把这把 DEK 加密成密文 DEK，连同版本号 key_id 一起返回；第四步，apiserver 把密文数据、密文 DEK 和 key_id 打包落盘到 etcd。\n\n这套设计高明在哪里？第一是极致安全，主密钥 KEK 永不落控制面磁盘，哪怕黑客把整台控制面硬盘和 etcd 备份全偷走也解不开；第二是超高性能，读路径时 apiserver 会在内存里缓存解密后的 DEK，命中缓存直接瞬时解密返回，不用每次读 Secret 都跨网络调外部 KMS；第三是无感零停机轮换，靠 key_id 精准定位历史主密钥版本。对照右下角选型表，教学和离线小集群用 aescbc 或更现代的 secretbox，云上与合规生产请坚定拥抱 KMS v2。数据线收官，我们切入第三条安全线——Worker 节点上的 kubelet。",

  "slide-14":
    "聊完控制面和 etcd，很多运维的警惕心就松懈了，觉得只要死死守住 6443 端口就高枕无忧。大错特错！每一台工作节点上的 kubelet 都监听着 10250 HTTPS 端口，apiserver 查容器日志、执行 kubectl exec、抓取监控指标全靠调它。\n\n早年业内发生过好几起极其惨烈的挖矿木马横向扩散事件，原因根本不是 apiserver 被攻破了，而是云主机安全组不小心把工作节点的 10250 或者历史遗留的 10255 只读端口暴露给了内网甚至公网，并且 kubelet 开着匿名访问！黑客扫通端口后，直接发请求在节点所有容器里批量执行恶意命令，整片节点瞬间沦陷。我们翻到下一页，逐行核对 kubelet 的生产安全红线。",

  "slide-15":
    "大家看左侧 /var/lib/kubelet/config.yaml 这几行配置，这就是 kubeadm 默认帮我们筑牢的节点入口防线，也是实验 14 Lab 1 必查的核对项。\n\n这里面体现了 Kubernetes 极其克制的“统一委托哲学”：kubelet 自己压根不维护用户表，也不存独立的权限清单。第一，authentication 里的 anonymous.enabled 必须为 false，彻底封死未携带凭据的匿名请求；第二，开启 webhook 认证，kubelet 收到请求后，把对方出示的 Token 甩给 apiserver 的 TokenReview 接口去验真；第三，authorization.mode 必须设为 Webhook，至于对方到底有没有权限对某个 Pod 做 exec，交给 apiserver 的 SubjectAccessReview 按集群同一套 RBAC 规则来裁决。\n\n最后盯紧底部两条红线：readOnlyPort 必须设为 0，彻底关闭不需要认证就能扒走整台节点 Pod 和环境变量信息的 10255 只读口；protectKernelDefaults 设为 true，守住内核安全参数基线。记住，任何生产环境里，只要看到有人把 anonymous 改成 true 或者把授权模式改成 AlwaysAllow，一律按最高级别安全事故立刻拦截。防线筑牢了，万一真有人越权操作或者删库跑路，怎么做到“出事一定查得到”？看下一页的 API Server 审计日志。",

  "slide-16":
    "大家先分清审计日志 Audit 和 kubectl get events：Events 只记对象状态变化，默认保留一小时供日常排障；而 Audit Logs 是不可篡改的安全“天眼”，按时间顺序记录每一条访问 kube-apiserver 的请求——谁、源 IP、何时、操作了什么资源、返回码多少，是等保、SOC2 合规与入侵溯源的硬依据。\n\n看图里的四阶段和四级别：请求进入 apiserver 依次经过 RequestReceived、流式响应开始的 ResponseStarted、完成态 ResponseComplete，以及崩溃时的 Panic；详细度分 None、Metadata、Request 和 RequestResponse 四档。规则自上而下“首次命中即生效”，所以降噪和高敏规则要放最前面。\n\n送大家两条真金白银的生产调优铁律：第一，顶层务必配 omitStages 跳过 RequestReceived，只等完成态落盘，瞬间砍掉近一半冗余日志还不丢取证信息；第二，secrets 最高只能配 Metadata，绝不允许开 Request 或 RequestResponse，否则数据库密码会原封不动打进 audit.log 并流入 ELK，彻底击穿 etcd 静态加密！开启时还要配齐 maxage、maxbackup、maxsize 轮转参数防打爆根盘。下一页我们把第 9 到 13 章拼成纵深防御全景。",

  "slide-17":
    "这一页是整个安全篇从第 10 章到第 14 章的大收束。大家先看上方“Secret 的三道保护”：RBAC 决定谁有资格读，etcd 静态加密或 KMS v2 决定偷走磁盘也解不开，审计只记 Metadata 防止密码从日志侧漏。顺带提醒大家生产里严禁碰的 Secret 三大反模式：绝不把明文 Secret YAML 提交进 Git 仓库（哪怕后面删了，Git 历史里照样留底），尽量别用 kubectl apply 直接写含密码的对象（避免 last-applied-configuration 注解多留一份明文副本），更绝不能在审计策略里记录 Secret 正文。\n\n再看下方这四层纵深防御全景图：第 1 层是第 10 章的网络隔离，NetworkPolicy 默认拒绝加白名单，让非法流量压根到不了；第 2 层是第 12 章的身份与权限，OIDC 配合 Bound Token 和最小权限 RBAC，让越权者拿不到；第 3 层是第 13 章的准入与容器加固，PSA 锁 v1.38、原生 CEL 策略、非 root 只读容器加 Cosign 验签，让隐患进不来、逃不出；第 4 层就是今天第 14 章的基础设施底座，mTLS 轮换、KMS v2 静态加密、kubelet Webhook 和审计留痕，让偷走解不开、出事查得到。\n\n这就是安全架构里最核心的纵深防御思维：我们从不赌任何一道防线永不失守，而是让每一层都独立兜底，任何单点被突破都不致命。那这么多加固项靠人肉核对肯定会漏，下一页我们看业界公认的自动化核查标准 CIS Benchmark。",

  "slide-18":
    "把这么多安全基线落到几十上百个集群里，靠运维工程师拿 Excel 逐台登录核对显然不现实。业界公认的标尺就是 CIS Kubernetes Benchmark，它把整座集群拆成了控制面文件权限、kube-apiserver、etcd、controller-manager 与 scheduler、Worker kubelet 以及工作负载策略六大检查域。\n\n大家扫一眼表格里的硬红线：控制面的 manifests 清单、各类 conf 和 pki 下的私钥文件权限必须锁死 600；apiserver 关闭匿名认证、启用 Node 和 RBAC 授权、配齐静态加密与审计轮转；etcd 强制双向认证且数据目录权限 700；controller-manager 和 scheduler 仅监听本地 127.0.0.1 并关闭调试用的 profiling 接口；Worker 节点锁死 10250 和 10255；工作负载侧禁默认 SA 挂 Token、开 PSA v1.38 和默认拒绝网络策略。\n\n生产上我们通常用开源工具 kube-bench，在节点上或者以一次性 Job 方式一键跑完数百项扫描，它会自动识别你的 K8s 版本，逐项标出 PASS、FAIL 和 WARN，甚至直接贴出官方修复命令。不过这里给大家一句过来人的实战建议：千万别盲目追求一次性跑出百分之百全绿 PASS，有些托管云环境或者特定网络插件会有合理的架构例外；成熟团队的做法是结合等保或 SOC2 要求固化自己的豁免基线，再把 kube-bench 接进集群升级和季度巡检流程里防配置回归。下面我们进本章小结。",

  "slide-19":
    "我们来把第 14 章的六大支柱快速收一下口。首先是三大独立 CA 信任链，根证书十年、叶子证书一年，私钥严控 600 权限，控制面用 kubeadm certs renew all 续期后别忘了重载静态 Pod 并刷新 admin.conf，Worker 节点则靠 kubelet 自动轮换。其次是 etcd 数据安全，教学实验我们用 aescbc 加末尾 identity 兜底并通过进容器跑 etcdctl 验证密文前缀，而生产环境强烈推荐 KMS v2 信封加密，本地缓存 DEK、云端 HSM 托管 KEK，兼顾高安全与零停机轮换。\n\n接着在节点与合规侧，kubelet 严禁匿名访问和 AlwaysAllow，彻底关掉 10255 只读口，认证授权全部 Webhook 委托给 apiserver；审计日志记住跳过 RequestReceived 砍半体积、secrets 最高只记 Metadata 防泄密；最后用 kube-bench 定期跑 CIS 核查，把第 9 到 13 章拧成完整的四层纵深防御体系。课后大家趁热打铁完成实验 14 的 Lab 1，修改 apiserver 静态清单前千万记得先备份到 /tmp。后续第 18 章，我们会把证书续期、etcd 快照备份恢复、节点排空和版本升级串联成完整的生产维护流程。",

  "slide-20":
    "最后我们挑三道最硬核的思考题一起过一下思路。先看第二题，相比本地 aescbc，KMS v2 信封加密里 DEK 和 KEK 怎么分工？记住：DEK 由 apiserver 本地生成并缓存，负责加密庞大的 Secret 数据体，保证读写低延迟；KEK 永不离开云端 KMS 或 HSM，只负责把小小的 DEK 加密保护起来，既防止控制面失守泄露主密钥，又能靠 key_id 无损轮换。\n\n再看第三题，修改 EncryptionConfiguration 漏掉末尾的 identity 会怎样？存量 etcd 里未加密的老 Secret 会立刻解密失败，apiserver 报 unable to transform key，直接拖垮核心控制面，所以上线和迁移期末尾必须保留 identity 兜底。\n\n最后看第四题，审计策略里 omitStages 跳过 RequestReceived 能在不丢关键取证信息的前提下砍掉近一半日志量，而 secrets 绝不能记请求和响应体，最高只记 Metadata，否则等于亲手把明文密码送进日志平台。安全篇到这里就全部圆满收官了，大家抓紧把实验 14 全部打通，我们第 15 章《操作系统、内核加固与微服务隔离》（运维见第 18 章）见。"
};
