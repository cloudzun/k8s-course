"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到第 12 章《认证与授权》。前面十章里，我们一直拿着超级管理员的 admin.conf 在集群里畅通无阻，想删哪个 Pod 就删哪个，想改什么配置就改什么。但进了真实的生产环境，一个集群里同时跑着几十个业务团队、上百个微服务，如果人人手里都是一把万能钥匙，一次误操作或者一次容器被攻破，整座集群就会全线沦陷。\n\n从今天这一章开始，我们正式切入 Kubernetes 的安全体系。本章我们聚焦 API Server 安全模型的前两道门——认证和授权，把 X.509 证书、OIDC 企业单点登录、Bound ServiceAccount Token 以及 RBAC 彻底打通，待会儿也会结合实验 12 的八个实验（Lab 1 到 Lab 6 必做，Lab 7 和 Lab 8 推荐）和大家亲手练一遍。我们翻到下一页，先看这章要拿下哪些核心能力。",

  "slide-02":
    "大家看屏幕上的八条学习目标，字数不少，其实归拢起来就是三条非常清晰的主线。第一条线是建立全局安全观，搞明白 API Server 的三道门是怎么串行工作的，尤其是彻底分清 401 认证失败和 403 授权拒绝到底差在哪儿。\n\n第二条线是认清身份和凭据，知道给人用的 User 和给程序用的 ServiceAccount 本质区别是什么，弄懂 X.509 证书链、现代企业首选的 OIDC 结构化认证，以及 v1.24 之后全面推行的 Bound SA Token 为什么比旧版静态 Secret 安全得多。\n\n第三条线就是全章的绝对重头戏——RBAC，掌握四个对象的交叉生效规则、自定义 rules 的三要素，还有排障神器 kubectl auth can-i。提醒一下准备考 CKA 的同学，RBAC 是考场高频必考题，今天把这三条线吃透，考试和生产排查都会非常稳。我们马上进入 11.1 节。",

  "slide-03":
    "第 2 章我们讲过，kube-apiserver 是整个集群唯一的星型入口，不管是你本地敲的 kubectl，还是节点上的 kubelet，还是 Pod 里的业务代码，只要操作集群资源，都必须经过 API Server。\n\n大家想一下，把进机房的安保流程套到 API Server 上，正好就是三道门：第一道门刷工牌确认“你是谁”，这就是认证；第二道门刷门禁卡决定“你能进哪间机柜区”，这就是授权；第三道门安检员开箱检查你“带进去的东西合不合规”，这就是准入控制。这章我们专攻前两道门，第三道门留到第 13 章展开。我们看下一页的完整链路图。",

  "slide-04":
    "大家沿着屏幕上方从左往右看，每一条请求落盘到 etcd 之前，必须严格串行闯过这三道门，而且每一关都有自己独立的拒绝出口。如果凭据无效、证书过期或者 CA 签名对不上，第一道门直接拦截，返回 401 Unauthorized；身份核验通过了，就会交给第二道门 RBAC 检查你有没有操作权限，没权限就返回 403 Forbidden；就算你有权限，请求内容违反了配额或者 Pod 安全策略，第三道门照样会把它拦在 etcd 门外。\n\n一线排障里我最常跟团队强调一句话：看到权限报错千万别慌，第一步先判断请求死在了哪一道门。只要看到 Unauthorized，立刻去查证书、Token 和 kubeconfig；看到 is forbidden 并且明确打印出某个用户名 cannot 做什么操作，说明身份已经认出来了，问题铁定在 RBAC 授权；要是报错里出现 exceeded quota 或者 violates PodSecurity，那就是第三道门准入控制拦下来的。记住这套分诊法，排障效率能直接翻倍。下面我们推开第一道门——认证。",

  "slide-05":
    "进入 11.2 节之前，我先问大家一个问题：前面十章我们天天敲 kubectl，你有没有想过，自己到底是用什么身份连上 API Server 的？再进一步，如果我们想给新入职的同事建一个账号，Kubernetes 里有没有 kubectl create user 这条命令呢？\n\n答案是没有。Kubernetes 内部压根不维护传统意义上的“用户数据库”，它把访问者明确分成“给人用的 User”和“给程序用的 ServiceAccount”，并且只认“可信签发方颁发的凭据”。我们翻到下一页，把这两类身份主体和主流认证链路放在一张表里对照看清楚。",

  "slide-06":
    "大家看上面的对比表，千万不要把 User 和 ServiceAccount 混为一谈。User 面向的是管理员和开发者这样的人类用户，它在集群里没有对应的资源对象，你敲 kubectl get users 是会报错的，集群完全靠外部的 X.509 客户端证书或者企业 SSO 颁发的 OIDC JWT 来识别你。而 ServiceAccount 是实实在在存在于某个命名空间里的 K8s 资源对象，专门给 Pod 里的进程或者 CI/CD 流水线使用，它在集群内部的完整用户名格式固定写成 system:serviceaccount:命名空间:SA 名称。\n\n再看下面的四条认证链路，不管请求走的是 X.509 双向 TLS、企业 OIDC 单点登录、Bound SA Token，还是外接的 Webhook 认证器，它们在 API Server 里的终点都是完全一样的——提取出统一的 UserInfo，包含用户名和用户组，然后原封不动移交给下一关 RBAC。也就是说，RBAC 根本不在乎你是拿证书登录还是拿 OIDC 登录的。如果公司里有几百号研发要连集群，难道要挨个手签证书吗？显然不行，我们翻到下一页看企业生产怎么用 OIDC 解决管人的难题。",

  "slide-07":
    "在真实的互联网和金融企业里，人员认证几乎百分之百对接 OIDC 单点登录，比如 Keycloak、Dex、Okta 或者 Entra ID。大家顺着上面的四步流程看：研发先在企业 SSO 里完成账号密码加 MFA 双因素验证，换回一张短期有效的 ID Token；接着本地 kubectl 借助 kubelogin 插件把这个 JWT 放进请求头，并在过期前自动刷新；API Server 收到后用发行方的 JWKS 公钥验签，提取出用户名和所属部门组，再直接匹配集群里的 RBAC 规则。\n\n这里有个非常值得关注的新演进：过去我们都是在 kube-apiserver 启动参数里写 --oidc-issuer-url，这种老写法有个致命缺点，一个集群只能配一套身份源，改一次参数还得重启 API Server。现在 v1.34 之后已经全面 GA 的 StructuredAuthenticationConfiguration，通过加载一份 YAML 文件，不仅能同时接多套 OIDC 身份源，还能用 CEL 表达式动态给用户名加上 oidc: 前缀、给用户组加上 corp: 前缀，甚至直接写规则拒绝未验证邮箱的账号登录，而且支持热加载不用重启控制面。\n\n这套方案给安全运维带来的最大红利是什么？员工离职或者转岗时，IT 部门只要在公司 SSO 里一点禁用，几分钟内他在所有集群里的权限自动彻底失效，再也不用提心吊胆去清理旧证书了。不过理解了企业级 OIDC 之后，集群底层组件和管理员日常还是离不开 X.509 证书，我们翻到下一页把它的机制拆透。",

  "slide-08":
    "第 3 章用 kubeadm 初始化集群时，控制面在 /etc/kubernetes/pki 目录下生成了集群根 CA，也就是 ca.crt 和 ca.key。X.509 双向 TLS 认证的原理其实非常朴素：管理员用私钥生成签名请求时，把证书主题里的 CN 字段填成用户名，比如 CN 等于 train，把 O 字段填成用户组，比如 O 等于 devs，再用集群的 ca.key 签发出来。只要把客户端证书、私钥连同 CA 公钥和 API Server 地址写进 kubeconfig，kubectl 发起 HTTPS 握手时，API Server 一验证是自己根 CA 签的且没过期，就会直接认定当前请求者是 train，属于 devs 组。\n\n这就是我常说的“签发证书即创建用户”。但这里藏着一个非常凶险的生产大坑：Kubernetes 默认不检查 CRL 或 OCSP 证书吊销列表！我见过一家公司给十几个外包开发一人签了一张一年期的 X.509 证书，结果有人提前离场，安全团队才发现根本没办法单独作废那一张证书，除非把整个集群的根 CA 全部轮换一遍。所以记住这条红线：X.509 证书只适合集群系统组件和极少数应急管理员，日常给大批员工绝不能签长期证书。\n\n哪怕必须签发，生产也推荐使用 Kubernetes 的 CertificateSigningRequest 也就是 CSR API，提交申请后由管理员执行 kubectl certificate approve 并限定较短的 expirationSeconds，全程无需把高危的 ca.key 到处拷贝。而同一个 kubeconfig 文件里可以同时存多个 cluster、user 和 context，实验 12 Lab 1 和 Lab 2 我们就会亲手用 kubectl config use-context 在管理员和普通用户之间丝滑切换。人用的认证讲完了，下一页我们看 Pod 和自动化程序靠什么认证。",

  "slide-09":
    "ServiceAccount 是集群里程序的身份证，而自 Kubernetes v1.24 起，SA Token 机制发生了一次里程碑式的安全升级，在我们现在的 v1.38 环境里已经是绝对默认的标准。很多同学看网上的老教程，建完 SA 就去翻 Secret 找静态 Token，结果发现根本找不到，就是因为机制彻底变了。\n\n大家看上面这张新旧对比表，就能明白官方为什么要下狠手改掉旧机制。v1.24 之前，每建一个 SA 就会自动生成一个永不过期的静态 Secret Token，而且它只绑定 SA 本身，不管被黑客从容器里偷走还是不小心打进日志里，拿到集群外面照样永久有效，一旦泄露就是永久沦陷。而现在的 Bound ServiceAccount Token 由 TokenRequest API 动态签发，默认有效期只有一小时，挂载进 Pod 后由 kubelet 在后台无感自动轮换；更关键的是，它同时绑定了具体的 Pod 对象、Pod UID 和受众 audience，只要这个 Pod 一删除，对应的 Token 瞬间作废。\n\n实操里有两个要点大家一定要记住：命令行临时拿 Token，统一使用 kubectl create token 加上 duration 参数动态签发短期 JWT；而在写业务 Pod 清单时，像前端、Nginx、纯数据库这类压根不需要调用 API Server 的普通容器，一定要在 ServiceAccount 或 Pod 上显式设置 automountServiceAccountToken 为 false，避免容器被攻破后攻击者顺手偷走挂载在默认路径下的 Token 去横向探测集群。确实需要调 API 的 Pod，再像右下角那样用 projected 卷按需声明挂载。认证这一关我们彻底打通了，接下来进入第二道门——RBAC 授权。",

  "slide-10":
    "通过认证只说明 API Server 认识你是谁，并不代表允许你随便删库或者改配置。进入 11.3 节，我们来啃全章最核心的授权模型——RBAC，也就是基于角色的访问控制。\n\n大家先记牢 RBAC 的底层哲学：它是纯白名单累加制，没有显式的 Deny 拒绝规则。默认情况下你什么权限都没有，管理员给你绑的每一条 rule 都会做并集叠加，所以绝对不能想着“先给个大权限，再写一条规则把危险权限收回”，在 RBAC 里这是做不到的。整个 RBAC 拆解开来就是三样东西：主体 Subject 回答“谁”，角色 Role 或 ClusterRole 定义“能干什么”，绑定 Binding 把前两者连起来并决定“在哪里生效”。我们翻到下一页，看四个对象的完整关系图。",

  "slide-11":
    "这张四对象关系图是整个第 12 章最重要的架构图，大家一定要刻在脑子里。最左边是三类主体 Subject，包括人类用户 User、用户组 Group 和程序身份 ServiceAccount；最右边是两类权限清单，命名空间级的 Role 和全集群级的 ClusterRole；中间的 RoleBinding 和 ClusterRoleBinding 负责牵线搭桥，而且真正拍板权限生效范围的是中间的 Binding。\n\n请大家死死盯住下面这组交叉组合规律：RoleBinding 既可以绑 Role，也可以绑 ClusterRole，而且当 RoleBinding 引用一个 ClusterRole 时，它的权限会被精准收窄到这个 RoleBinding 所在的命名空间里，绝不会越界；反过来，ClusterRoleBinding 只能绑 ClusterRole，如果你试图拿 ClusterRoleBinding 去绑一个命名空间级的 Role，API Server 会直接报错拒绝。\n\n生产上还有一个黄金习惯：尽量把权限绑给 Group 用户组，而不是绑给一个个具体的个人 User，这样新人入组或转岗只要在 OIDC 或证书 O 字段里调整组归属，完全不用满集群改 Binding。另外顺便提一个内置最高特权组 system:masters，kubeadm 生成的 admin.conf 就挂在这个组下，它在代码层面是直接绕过 RBAC 鉴权的，无论什么情况下都绝不能随手把普通账号塞进 system:masters。下面两页我们把 Role 和 Binding 的边界再夯实一遍。",

  "slide-12":
    "先对比权限清单这一侧：Role 和 ClusterRole 的分工非常清晰。只要你管的是某个命名空间里的家务，比如 default 里的 Pod、Service、ConfigMap 或者 Deployment，建一个命名空间级的 Role 就够了，创建时必须指定 namespace。\n\n那什么时候必须用 ClusterRole 呢？主要有两大场景：第一类是操作根本不属于任何命名空间的集群级资源，像 Node、PersistentVolume、Namespace、StorageClass，或者访问 /healthz 这类非资源型 URL；第二类是你想跨全集群所有命名空间查看资源，或者想定义一份“全公司通用的标准权限模板”，比如标准研发只读权限，让几十个业务团队的命名空间各自复用。\n\n这里最容易搞混的一点我再强调一次：创建了一个 ClusterRole，并不代表拿到它的人就拥有全集群权限！ClusterRole 只是一份权限菜单，到底是在一间屋子里生效，还是整栋大楼都生效，完全取决于下一页的 Binding 怎么绑。",

  "slide-13":
    "这页和上一页正好互为镜像，我们盯紧最后一行。RoleBinding 就是一道“命名空间围栏”，你把它建在 dev 命名空间里，里面不管装的是 Role 还是 ClusterRole，最终授权都牢牢锁死在 dev 这一亩三分地内，而且像 Node、PV 这类集群级资源也会自动被排除在外；而 ClusterRoleBinding 是一张“全集群通行证”，只接受 ClusterRole，一绑上就对全集群所有命名空间和集群级资源生效。\n\n我们来做个小推演：假设你们公司有十个研发团队，分别用十个命名空间，你想让每个团队都在自己的命名空间里只读 Pod 和 Service，但彼此完全隔离，总不能傻乎乎地复制粘贴十份一模一样的 Role 吧？最优雅的写法就是全集群只维护一份 ClusterRole，甚至直接复用内置的 view，然后在十个命名空间里各自建一条 RoleBinding 指过去。\n\n顺便提醒一个生产排障最高频的笔误：当你用 RoleBinding 给跨命名空间的 ServiceAccount 授权时，YAML 里会出现两个 namespace——metadata 下的 namespace 决定“权限在哪个命名空间生效”，而 subjects 里的 namespace 指的是“这个 SA 自己住在哪儿”。实验 12 Lab 4 和真实 CI/CD 流水线里，十次配错有八次都是把这两个 namespace 写反了。下面我们看怎么手写自定义 Role 的 rules。",

  "slide-14":
    "如果内置角色粒度不够细，需要手写自定义 Role 或 ClusterRole，核心就是把 rules 里的三要素写准。第一要素是 apiGroups，这是 CKA 考试和日常运维的头号翻车点：Pod、Service、ConfigMap、Secret 这些核心组的资源，apiGroups 必须写成空字符串，也就是一对紧挨着的英文双引号！千万不要凭感觉写成 core 或者 v1，写错之后 RBAC 引擎匹配不到任何组，权限形同虚设，请求照样报 403 Forbidden。Deployment、StatefulSet 属于 apps 组，Job、CronJob 属于 batch 组。记不住怎么办？千万别猜，敲一句 kubectl api-resources 看 APIGROUP 那一列，百分之百准确。\n\n第二要素是 resources，必须全部用小写复数形式，比如 pods、deployments。这里要注意子资源的斜杠写法：很多运维给了研发 pods 的只读权限，结果研发一查日志或者一进容器终端还是报错，原因就是查日志需要单独放行 pods/log，进终端需要放行 pods/exec 的 create 权限，端口转发需要 pods/portforward。另外，如果只想授权操作某一个特定名字的对象，还可以加上 resourceNames 列表做二次收口。\n\n第三要素是 verbs 动作动词，常见的是 get、list、watch、create、update、patch、delete，尽量精确列出，别动不动图省事写个星号通配符。顺带补充一个进阶机制：内置的 view、edit、admin 其实用了 ClusterRole 的 aggregationRule 聚合规则，以后你往集群里装新 CRD，比如 Envoy Gateway 的 HTTPRoute，只要子角色打上对应的 aggregate-to-view 标签，权限就会自动汇总进去，根本不用人工改内置角色。我们翻到下一页，看看这四个开箱即用的内置角色。",

  "slide-15":
    "日常运维里其实有八成场景根本不用自己从头手写 rules，Kubernetes 已经内置了四套千锤百炼的 ClusterRole 模板。最底层是 view，命名空间内只读，而且设计得非常贴心——默认排除了 Secrets 的读取权限，防止日常排查的研发顺手把生产数据库密码拖走，所以它是日常只读账号的首选。\n\n往上走一级是 edit，可以在命名空间内读写绝大多数业务工作负载和配置，但刻意禁掉了修改 Role 和 RoleBinding 的权限，防止拿到 edit 的人自己给自己提权。不过大家千万留神：edit 是包含读写 Secrets 权限的！给研发某个生产命名空间的 edit 之前，一定要先确认里面没有不该暴露的高敏密钥。\n\n再往上是 admin，拥有单个命名空间内的几乎全部控制权，包括在里面创建和修改 RBAC，通常配合 RoleBinding 交给业务团队的命名空间负责人。最顶层就是全集群无限制的 cluster-admin，严格限制只留给平台管理员或应急排障。记住一个原则：优先用内置 ClusterRole 配合 RoleBinding 落地，实在需要更细粒度控制时再去自定义。",

  "slide-16":
    "学完认证和 RBAC，这一页我们专门把初学者最容易混淆的一个概念彻底焊死：证书有效或者 Token 有效，绝对不等于你有权限操作集群。\n\n大家跟着屏幕上的三步走一遍实验 12 里的真实场景：第一步，我们用集群 CA 给 train 签发了一张合法的客户端证书并切好了上下文，这时候敲 kubectl 已经能和 API Server 顺利完成 TLS 握手，401 Unauthorized 彻底消失了；但紧接着第二步，执行 kubectl get pods，终端立刻弹出一行 403 Forbidden：User train cannot list resource pods。\n\n大家仔细品一下这行报错里的细节：API Server 已经准确无误地喊出了你的名字 train！这恰恰证明第一道门认证已经满分通过，拦住你的是第二道门——因为 train 身上还没有任何 RoleBinding 或 ClusterRoleBinding。到了第三步，我们只要把绑定一创建，下一秒再敲命令立刻成功，因为 RBAC 是每次请求实时校验的，权限毫秒级生效，完全不需要重启任何控制面组件。下面我们把视角拉升到生产治理和排障实战。",

  "slide-17":
    "真实生产里，很多安全事故的根源就是图省事把 cluster-admin 绑给了测试账号或 CI 流水线。上面四张卡片总结了最小权限四条铁律：开发排查给 view 按需加 pods/log；按团队拆命名空间用 RoleBinding 隔离；业务 Pod 专属 SA 最小授权并关闭无用自动挂载；定期审计清理僵尸绑定。同时警惕四类隐蔽提权权限：bind 和 escalate 能给自己绑 cluster-admin，impersonate 能冒充超管，写 pods 配合特权容器能控宿主机，审批 CSR 则能自签 system:masters 证书。\n\n分享个一线排障案例：一家公司 GitLab CI 用 ci 命名空间的 deployer SA 发布 prod 的 Deployment，全线报 403。第一步看到报错打印出了完整 SA 名，锁定是 RBAC；第二步立刻跑 kubectl auth can-i get deployments.apps -n prod --as=system:serviceaccount:ci:deployer，不用切 kubeconfig 就验出 no；排查发现管理员不仅把 RoleBinding 错建在 ci 里，还把 apiGroups 错写成 core 漏了 apps。把绑定挪回 prod 并修正组名后，auth can-i 秒变 yes，流水线瞬间恢复。\n\n顺带提一句，kubeadm 默认开着 Node 与 RBAC 双授权，Node 授权器限制每台 kubelet 只能读本机 Pod 关联的 Secret，就算单台节点沦陷也偷不走全集群密码。下一页看实验 12 怎么亲手落地。",

  "slide-18":
    "理论已经全部铺平，接下来我们要在实验 12 的 Lab 1 到 Lab 6 里把整条认证授权链路跑通。大家看表格里的推进节奏：Lab 1 带大家先摸清 /etc/kubernetes/pki 的家底，亲手给 train 签发客户端证书配好 kubeconfig，直观感受“认证通过却报 Forbidden”；Lab 2 切到 v1.24 之后的现代机制，创建 ServiceAccount 并用 kubectl create token 签发短期动态 JWT；Lab 3 和 Lab 4 分别给用户和 SA 写自定义 rules 和 RoleBinding，亲眼验证跨命名空间立刻被拒的作用域隔离；Lab 5 进阶体验不碰 ca.key 的 CSR API 审批签发流。\n\n这里特别要给大家同步一个 2026 年的重要变化：Lab 6 虽然沿用了 Web UI 综合演练的主题，但老牌的 kubernetes-dashboard 已经于 2026 年 1 月正式归档退役，原仓库也已经不可用。我们在 2026 年 12 月的实测环境里已经把 Lab 6 全面升级为官方 SIG UI 继任项目 Headlamp！Headlamp 默认不会偷懒给你建高权限绑定，我们会用 Helm v4 部署它，再建一个专属 SA 配合最小权限比如 view 只读角色，用 kubectl create token 签出短期 JWT 粘进浏览器登录。做完这一关，整章所有概念就会彻底连成闭环。",

  "slide-19":
    "动手做实验之前，我们用一分钟把第 12 章的骨架压缩打包一下。首先记住 API Server 三道门：第一道认证决定你是谁，失败弹 401；第二道授权决定你能干什么，失败弹 403；第三道准入检查请求内容合不合规。在认证这一关，X.509 适合系统组件和极少数管理员，企业大规模管人认准 OIDC 加上 StructuredAuthenticationConfiguration，而集群里的程序统一走 v1.24 之后的 Bound SA Token，用 kubectl create token 动态签发，不需要调 API 的业务 Pod 坚决关闭自动挂载。\n\n在授权这一关，死记两句口诀：“Role 定权限清单，Binding 定生效范围”以及“核心组 apiGroups 必须写空字符串”。优先用 Group 配合内置的 view、edit、admin 和 RoleBinding 做命名空间隔离，排障前后随手敲一句 kubectl auth can-i --as 做正反双测，稳准狠不翻车。搞定了“谁能进集群”，下一章我们就跨进第三道门，解决“提交的 YAML 和容器本身安不安全”。",

  "slide-20":
    "最后我们留两分钟，挑几道高频思考题快速对一下答案。先看第一题，为什么说签发一张用户证书就等于创建了一个用户？因为 Kubernetes 没有内部用户表，只信任集群 CA 的签名，直接把证书里的 CN 当用户名、O 当用户组，但也正因为缺少 CRL 吊销机制，离职管理困难，所以企业大规模管人必须上 OIDC。\n\n再看第三题和第五题：v1.24 之后的 Bound SA Token 彻底淘汰了永不过期的静态 Secret，改为默认一小时自动轮换、绑定 Pod UID 和 audience，Pod 一删 Token 立刻作废；而自定义 Role 里核心组的 apiGroups 必须写空字符串，错写成 core 或 v1 会直接匹配失败报 Forbidden。\n\n最后一题，证书有效但 get pods 报 Forbidden，百分百卡在第二道门 RBAC 授权，直接敲 kubectl auth can-i list pods --as=train 一秒确认，补上绑定毫秒级生效。大家现在就可以切到实验环境，把实验 12 的 Lab 1 到 Lab 8 完整走一遍，特别是亲手体验 Headlamp 的 Token 鉴权登录，我们第 13 章见。"
};
