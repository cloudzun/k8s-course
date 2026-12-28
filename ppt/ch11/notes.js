"use strict";

module.exports = {
  "slide-01": "【讲解要点】第 11 章进入 Kubernetes 安全核心——认证与授权。前十章我们一直拿着超级管理员 admin.conf 畅通无阻，但生产集群多人共用、微服务林立，必须用“三道门”和 RBAC 把身份与权限收拢起来。\n【实验衔接】配套实验 09（Lab 1-6）将亲手签发用户证书、用 kubectl create token 签发短期 SA JWT、配置 RBAC，并最终用官方 SIG UI Headlamp 完成 Token 登录闭环。\n【建议时长】2 分钟｜过渡：先快速浏览本章 8 项学习目标，抓准 CKA 必考的 RBAC 与 Token 机制。",

  "slide-02": "【讲解要点】不要逐条照读，把 8 条目标归为三大核心：第一，理解 API Server 安全三道门与“认证不等于授权”；第二，掌握 X.509、OIDC 结构化认证与 v1.24+ Bound SA Token；第三，精通 RBAC 四对象、rules 三要素和 kubectl auth can-i 验权。\n【避坑/CKA 提示】CKA 考场几乎必出至少一道 RBAC 实操题（建 SA、写 Role/ClusterRole、做 Binding 并用 auth can-i 验证），本章动手练熟能稳稳拿分。\n【建议时长】2 分钟｜过渡：先从宏观视角看每一条 kubectl 请求进 API Server 时要闯哪三道门。",

  "slide-03": "【讲解要点】11.1 节把第 2 章提过的 API Server 安全链路彻底放大：任何请求落入 etcd 前都必须依次通过认证、授权、准入控制三道关卡，任一关失败立即短路拒绝。点明章节分工：本章啃透前两道门，第 12 章专攻第三道门准入安全。\n【互动/举例】类比进公司机房：刷工牌进大门是认证（你是谁），刷门禁卡进核心机柜区是授权（能进哪间），安保检查你没带易燃物才放行是准入控制（请求合不合规）。\n【建议时长】1 分钟｜过渡：看下一页架构图，记住三道门各自对应的报错状态码。",

  "slide-04": "【讲解要点】带学员从左到右看顶部四框与下方三个红色出口：认证失败直接弹 401 Unauthorized；认证过了但没权限弹 403 Forbidden；权限也有但违反安全基线（如特权容器被 PSA 或 CEL 策略拦截）则由准入控制拒绝，只有三关全过才能写入 etcd。对照表把机制和对应实验位置一目了然地标了出来。\n【避坑/CKA 提示】生产和考试遇到报错别慌，先看状态码定位“死在哪道门”：401 查证书过期、CA 或 Token；403 查 RBAC 绑定；报错里带 PodSecurity 或 validating admission policy 字样则是第三道门拦的。\n【建议时长】3 分钟｜过渡：三道门全景立住了，先深入第一道门——认证：API Server 怎么确认“你是谁”。",

  "slide-05": "【讲解要点】11.2 节讲透 Kubernetes 最反直觉的设计之一：集群里没有“用户表”，也没有 kubectl create user 这种命令。这一节要彻底区分 User（给人）和 ServiceAccount（给程序），并跟上 OIDC 结构化认证和 v1.24+ 动态短期 SA Token 两项现代演进。\n【互动/举例】可以问学员：以前装好集群直接能敲 kubectl，那我们到底是以什么身份连上 API Server 的？引导大家想到 ~/.kube/config 里的客户端证书。\n【建议时长】1 分钟｜过渡：先用一张表把两类身份主体和四种主流认证方式理清楚。",

  "slide-06": "【讲解要点】对照顶部表格强调本质区别：User 是外部概念，K8s 不存它的对象，靠外部证书或企业 SSO 声明身份；ServiceAccount 则是真实存在且带命名空间的 K8s 资源，供 Pod 内程序或 CI/CD 流水线调用 API，完整用户名固定为 system:serviceaccount:<ns>:<name>。下方 4 条认证链路重点点出 OIDC 已是企业大规模管人的事实标准。\n【避坑/CKA 提示】写 RBAC 授权或跑 auth can-i --as 模拟 ServiceAccount 时，必须严格写全前缀 system:serviceaccount:<命名空间>:<SA名>，漏掉前缀或命名空间一定会验证失败。\n【建议时长】3 分钟｜过渡：企业有几百上千名研发人员时不可能每人发一张证书，下一页看 OIDC 与结构化认证配置。",

  "slide-07": "【讲解要点】顺着顶部四步流程图走一遍企业 SSO 登录：研发用 Keycloak/Okta/Entra ID 拿到短期 JWT，kubectl 借助 kubelogin 插件携带并发起请求，API Server 验签并用 CEL 表达式动态提取带前缀的用户名和用户组，最后无缝交给 RBAC 授权。对比右侧卡片强调 v1.34+ GA 的 AuthenticationConfiguration 彻底取代了旧版单源 --oidc-* 参数，支持多 IdP、CEL 灵活映射且改配置热加载不重启 API Server。\n【互动/举例】强调企业安全最大收益：员工离职只需在公司 SSO 禁用账号，几分钟内集群权限自动彻底失效，再也不用去集群里焦头烂额地吊销静态证书。\n【建议时长】3 分钟｜过渡：理解了企业级 OIDC 后，我们再回头把实验和集群管理员最常用的 X.509 证书机制拆透。",

  "slide-08": "【讲解要点】沿着 1 到 4 步讲透底层信任链：API Server 只认自己信任的集群 CA 签名；管理员用 CA 给私钥签发证书时，证书里的 CN 字段直接就是用户名、O 字段就是用户组，这正是“签发证书即创建用户”的由来。再结合下方 kubeconfig 三段式（cluster/user/context）和两条命令，解释如何在同一台终端上丝滑切换管理员与普通用户身份。\n【实验衔接】实验 09 Lab 1-2 会带大家先查看 /etc/kubernetes/pki 证书目录，再亲手用 openssl 签发 train 证书并配置新 context。\n【建议时长】3 分钟｜过渡：人用的 OIDC 和 X.509 讲完了，集群里的 Pod 和自动化程序靠什么认证？看 Bound SA Token。",

  "slide-09": "【讲解要点】重点对比表格里 v1.24 前后的安全代差：旧版建 SA 会自动吐出一个永不过期的静态 Secret Token，一旦从容器或日志泄露就是永久沦陷；现代 Bound ServiceAccount Token 由 TokenRequest API 动态签发，默认 1 小时过期并在 Pod 内自动轮换，且绑定 Pod UID 与 audience，Pod 一删 Token 立刻作废。左码展示 v1.24+ 标准命令 kubectl create token，右码展示禁用默认自动挂载并按需 projected 挂载的安全写法。\n【避坑/CKA 提示】很多老教程还让你去 kubectl get secret 翻 SA 的静态 token，在 v1.24+ 集群里根本找不到；现在统一用 kubectl create token <sa> --duration=1h 动态签发短期 JWT。\n【建议时长】4 分钟｜过渡：身份核验通过了，但“认识你”不代表“允许你删库”，接下来进入第二道门——RBAC 授权。",

  "slide-10": "【讲解要点】11.3 节进入全章权重最高的 RBAC 模块。用一句话抓住 RBAC 的骨架：Subject（谁）、Role/ClusterRole（权限清单）、Binding（把两者粘在一起并决定生效范围）。这种三元解耦设计与第 10 章 PV/PVC 异曲同工。\n【互动/举例】提醒学员注意 K8s 权限体系的一个重要特征：RBAC 是纯“白名单累加制”，没有显式的 Deny（拒绝）规则，未授权即默认拒绝。\n【建议时长】1 分钟｜过渡：看下一页 RBAC 四对象关系全景图，把 4 种组合彻底画明白。",

  "slide-11": "【讲解要点】带学员从左到右读三列结构：左列三类主体（User/Group/SA），中列两种绑定，右列两种角色。核心必讲底部胶囊里的“交叉组合规则”：RoleBinding 绑 ClusterRole 是合法且极常用的技巧——它能复用一套集群级权限模板，同时把生效范围精准锁死在当前命名空间内；反之 ClusterRoleBinding 绑 Role 直接报错。另外点出 system:masters 是硬编码绕过 RBAC 的超级特权组，严禁乱塞普通用户。\n【避坑/CKA 提示】生产授权尽量通过 --group 对用户组授权，不要一个个绑定个人 User，这样新人入组或转岗只需调整组关系，不必满集群改 Binding YAML。\n【建议时长】4 分钟｜过渡：下面用两页把 Role vs ClusterRole 和两种 Binding 的边界再夯实一遍。",

  "slide-12": "【讲解要点】借助表格快速明确 Role 与 ClusterRole 的选型界限：只要涉及命名空间内的 Pod、Service、ConfigMap 等，建 Role 或复用 ClusterRole 都行；但凡要操作 Node、PV、Namespace、StorageClass 这类不属于任何命名空间的集群级资源，或者要跨全部命名空间查资源，就必须用 ClusterRole。\n【避坑/CKA 提示】再次重申中部警示卡的面试高频坑：建了一个 ClusterRole 并不意味着拿到它就拥有全集群权限，最终权限范围取决于你用的是 RoleBinding 还是 ClusterRoleBinding。\n【建议时长】2 分钟｜过渡：紧接着看两种 Binding 的生效范围对比。",

  "slide-13": "【讲解要点】这页与上一页互为镜像，重点盯紧表格最后一行：RoleBinding 是“命名空间围栏”，里面可以装 Role，也可以装 ClusterRole（装 ClusterRole 时会自动收窄到当前命名空间）；ClusterRoleBinding 是“全集群通行证”，只能装 ClusterRole。底部举例：实验 09 中用 RoleBinding 给 SA 授权后，访问本命名空间成功、跨命名空间立刻报 Forbidden，就是绑定范围生效的铁证。\n【互动/举例】现场出一道快问快答：想让小王在 dev 和 test 两个命名空间都能看 Pod，但不能看 prod，且不想维护两份 Role 规则，怎么做最优雅？答案是建 1 个 ClusterRole，分别在 dev 和 test 建 RoleBinding。\n【建议时长】3 分钟｜过渡：如果内置权限不满足需求，怎么手写自定义 Role 的 rules？看下一页语法拆解。",

  "slide-14": "【讲解要点】精讲左侧 YAML 的三条 rule 与右侧三要素：第一，apiGroups 填 API 组，核心组（Pod/Service/ConfigMap/Secret）必须写空字符串 \"\"，Deployment 在 apps 组，Job 在 batch 组；第二，resources 必须写复数形式，且支持斜杠子资源写法，比如看容器日志必须额外给 pods/log，进容器终端要给 pods/exec；第三，verbs 控制动作粒度，尽量别偷懒写通配符 *。\n【避坑/CKA 提示】CKA 考试记不住某个资源属于哪个 API 组千万别猜（把核心组写成 core 或 v1 是头号翻车点），直接敲 kubectl api-resources 看 APIGROUP 列最准。\n【建议时长】3 分钟｜过渡：日常运维其实 80% 场景不必手写 rules，K8s 已经自带了四套千锤百炼的内置角色，看下一页。",

  "slide-15": "【讲解要点】带学员看表格里四个内置 ClusterRole 的梯度：view 只读（且贴心地默认排除了 Secret 防止泄密）、edit 可读写工作负载与配置但不能改 RBAC 防止自己给自己提权、admin 拥有命名空间全权含 RBAC、cluster-admin 是全集群超级管理员。强调“内置 ClusterRole + RoleBinding”的黄金组合：比如在 prod 命名空间用 RoleBinding 绑定内置 edit，十秒钟就给研发配好安全边界。\n【避坑/CKA 提示】注意 view 默认不含 secrets 权限，而 edit 包含读写 secrets 权限——给研发某命名空间 edit 权限前，先确认里面没有不该暴露的敏感密钥。\n【建议时长】2 分钟｜过渡：学完认证和 RBAC 后，用一个经典排障场景把“认证”与“授权”彻底焊死。",

  "slide-16": "【讲解要点】这页专治初学者最容易混淆的概念。顺着 1、2、3 步带学员复现真实报错链：第 1 步拿到 CA 签发的 train 证书，kubectl 握手通过说明第一道门过了；第 2 步敲 get pods 却看到 User \"train\" cannot list resource \"pods\"，注意报错里 API Server 已经准确叫出了用户名 train，这恰恰证明认证成功、只是第二道门没绑任何权限；第 3 步一建完 Binding 立刻能用，因为 RBAC 是每次请求实时校验的，完全不需要重启组件。\n【实验衔接】实验 09 中给 train 签完证书立刻测 get pods 看到 Forbidden，再绑定权限秒变成功，正是这一页的完整再现。\n【建议时长】3 分钟｜过渡：懂得怎么赋权之后，怎么管好权限不泛滥，并在变更前后零风险验权？看最小权限与 auth can-i。",

  "slide-17": "【讲解要点】上半区四张卡总结生产治理四原则：拒绝全员 cluster-admin、按团队拆命名空间隔离、业务 Pod 专属 SA 最小授权并定期审计清理。下半区重点演示运维与 CKA 排障神技 kubectl auth can-i：无需切 kubeconfig、也不用拿真账号冒险操作，只要加上 --as=<用户> 或 --as=system:serviceaccount:<ns>:<sa> 就能瞬间模拟 API Server 的 RBAC 裁决。\n【避坑/CKA 提示】考试写完 Role 和 RoleBinding 后，务必用 kubectl auth can-i <verb> <resource> -n <ns> --as=... 正反各测一次（该通的返回 yes、不该通的返回 no），一秒确认满分不返工。\n【建议时长】3 分钟｜过渡：理论全齐了，下一页看实验 09 的 6 个核心实操任务怎么把本章串联落地。",

  "slide-18": "【讲解要点】对照表格带学员梳理实验 09 主线（同时提示手册中实际按证书目录、用户证书、SA、用户授权、SA 授权、Web UI 顺序编排）。特别强调 Lab 6 的 2026 基线升级：旧版社区 kubernetes-dashboard 已于 2026 年 1 月正式归档退役，我们的实验 09 Lab 6 已全面升级为官方 SIG UI Headlamp，学员将亲手为 Headlamp 建 SA、绑 RBAC、用 kubectl create token 签发短期 JWT 登录浏览器，一口气串通全章所有机制。\n【实验衔接】做完 Lab 1-6 后，强烈建议顺手完成手册里的 Lab 12（kubectl auth can-i 权限验证），为第 12 章 Lab 7-13 准入安全打好基础。\n【建议时长】2 分钟｜过渡：动手实验前，我们用一页小结把第 11 章的 8 条主干压缩打包。",

  "slide-19": "【讲解要点】用 8 条小结帮学员完成脑内索引：三道门对应 401/403/策略拒绝 → X.509/OIDC 结构化认证/Bound SA Token 三条认证路径 → kubectl create token 动态短期 JWT 与禁用默认挂载基线 → RBAC 四对象、交叉组合规则与 rules 三要素 → 认证不等于授权与 auth can-i 验权。顺势预告第 12 章将跨入第三道门（PSA、CEL 准入策略与 SecurityContext）。\n【互动/举例】请学员齐声核对两条口诀：“Role 定权限，Binding 定范围”以及“核心组 apiGroups 写空字符串”。\n【建议时长】2 分钟｜过渡：最后快速过一遍 6 道高频思考题，随后正式进入实验 09 动手演练。",

  "slide-20": "【讲解要点】挑第 2、3、5、6 题做口头快测：第 2 题结构化认证支持多 IdP、CEL 动态映射与热加载；第 3 题 Bound Token 短期自动轮换且绑 Pod UID 与 audience；第 5 题核心组必须写 \"\"，写 core/v1 会因不匹配直接返回 Forbidden；第 6 题出在第二道门授权，直接用 kubectl auth can-i list pods --as=train 快速定位。\n【实验衔接】请切换至实验环境完成实验 09（Lab 1-6 及推荐的 Lab 12），重点亲测 X.509 认证通过但 Forbidden、kubectl create token 动态签发短期 JWT，以及用 Headlamp 完成 RBAC 授权登录。\n【建议时长】3 分钟｜本章收尾：实验 09 前六关通关后，我们进入第 12 章准入安全，补齐 API Server 的第三道安全防线。"
};
