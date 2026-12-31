"use strict";

module.exports = {
  "slide-01":
    "前面十六章我们一直在手写裸 YAML，目的是带大家把 Pod、Deployment、Service 和 Gateway API 这些底层机制彻底吃透。但凡是在真实生产集群里管过几十套微服务的同学都知道，手写清单只适合原理学习，真正进入多环境高频迭代，必须靠标准化工具链撑起来。\n\n从今天第 17 章开始，我们正式切入企业级应用交付体系。本套课程对齐 2026 年 12 月最新实测基线，基于 Kubernetes v1.38 和 Helm v4.3.3，把应用打包、多环境差异定制以及 GitOps 持续交付串成完整闭环。学透这一章，你在生产上发微服务、应对新版 CKA 实操题都会非常从容。我们先看看本章的学习目标。",

  "slide-02":
    "这六条学习目标层层递进，帮大家把现代云原生应用交付的完整版图拼起来。我们会先剖析裸 YAML 在生产多环境下为什么一定扛不住，理清不同工具的职责边界；接着重点吃透 Helm v4.3.3 的 OCI 仓库模型、本地渲染加服务端提交流水线，以及 Helm v3 迈向 v4 的关键迁移要点——这里提前划一条红线，Helm v3 将在 2027 年 2 月 10 日正式停止安全补丁维护，老流水线必须提早切换。\n\n后半段我们转向无模板声明式的 Kustomize 覆盖机制，落地生产里最常用的 Helm 打包加 Kustomize 补丁组合架构，最后上升到 Argo CD 和 Flux 驱动的拉取式 GitOps 闭环与供应链签名防线。本章配套实验 13，会亲手演练 Helm v4.3.3 打包、升级、回滚和 kubectl apply -k，听完理论大家一定要趁热动手。",

  "slide-03":
    "我们先解决一个最根本的问题：既然前面用 kubectl apply 提交裸 YAML 都能把应用跑起来，为什么上了真实生产就一定要引入交付工具链？\n\n其实背后的工程思想非常朴素，就一句话——把“不变的应用拓扑结构”和“随环境变化的配置参数”彻底解耦。就像写业务代码时，我们绝不会把开发、测试、生产三套数据库地址硬编码进三份复制粘贴的源码里，管理 Kubernetes 资源清单也同样需要抽象和版本化。我们翻到下一页，具体拆解裸 YAML 的三大硬伤。",

  "slide-04":
    "很多团队刚上 Kubernetes 时，一套服务写十几个 YAML，切个测试环境改到手软，很快就会撞上这三个递进恶化的硬伤。第一是 DRY 原则彻底失守，dev、staging、prod 三套环境的清单九成内容完全一样，只差镜像标签、副本数、域名和资源配额，全靠复制粘贴，改了一处漏了三处，配置漂移根本防不住。\n\n第二是无法参数化，原生 YAML 只是静态数据结构，既没有变量也没有条件判断和循环，你没法在不同环境间开关特性，更没法把 Prometheus 或 Envoy Gateway 这种复杂组件打包分发给外部团队。第三是最致命的，缺乏应用级版本与回滚能力，十几个 Deployment、Service、ConfigMap 和 HTTPRoute 散落在目录里，一旦上线翻车，根本没法按一个整体原子回滚。\n\n下一章我们做 WordPress 实战，光一个博客就要十余份清单，所以生产多环境必须把结构写一次、把差异外部化、把状态版本化。",

  "slide-05":
    "看到这张定位表，大家先破除一个常见误区：Helm、Kustomize 和 GitOps 根本不是三选一的竞争关系，而是上下游紧密配合的黄金搭档。\n\nHelm v4 就像 Linux 里的 apt 或 dnf 包管理器，负责把资源模板和默认值打包成 Chart，走 OCI 仓库对外分发，原生搞定安装、升级和版本回滚；Kustomize 坚决不引入模板语言，像 git diff 的配置补丁层，用 base 加 overlay 精准管理内部业务的多环境差异；而 GitOps 则是把 Kubernetes 的声明式控制循环延伸到了应用交付层，让集群里的 Argo CD 或 Flux 持续比对并自动调和。\n\n记住决策逻辑：分发应用和装第三方组件选 Helm，内部多环境微调选 Kustomize，生产自动防漂移统一交由 GitOps 驱动。而且 2026 到 2027 新版 CKA 域 1 已明确强化 Helm 和 Kustomize 实操，这部分务必结合实验 13 练熟。",

  "slide-06":
    "分工理清之后，我们正式解剖 Kubernetes 生态里应用最广的包管理器——Helm v4。2025 年 11 月发布的 Helm v4 是六年来的首个大版本跃迁，我们课程对齐当前安全维护线 v4.3.3。\n\n它带来了几项极具含金量的架构升级：OCI 仓库正式成为一等公民，默认提交引擎从老旧的客户端三方合并切成了 Server-Side Apply，等待就绪也引入了能感知自定义资源的 kstatus。老版本 Helm v3 很快要在 2027 年 2 月退出历史舞台，所以这节我们直接按 v4.3.3 基线学，并把迁移雷区一次排清。",

  "slide-07":
    "理解 Helm 最核心的一句话是：模板渲染在你本地客户端完成，资源应用与版本记录在集群服务端发生。我们顺着图里第一步到第七步完整走一遍。第一步从 Harbor 或 GHCR 这类 OCI Registry 拉取 Chart 包，现在 Chart 和容器镜像共用同一套制品仓库、同一套 RBAC 鉴权和 Cosign 签名，彻底告别了传统 HTTP 仓库维护 index.yaml 容易并发冲突的老毛病。\n\n第二步解包后，第三步按优先级层叠合并内置 values.yaml、外部覆盖文件和命令行参数，如果 Chart 里配了 values.schema.json，还会在渲染前自动做一轮格式校验，直接把非法输入拦在门外。第四步由 Go Template 引擎在本地展开成纯 YAML，如果需要还能经过插件化的 Post-Renderer 做二次修补。\n\n最关键的演进在第五步：Helm v4 新装 Release 默认使用 Server-Side Apply 提交给 API Server，字段所有权由服务端精准追踪，大幅减少和 HPA 或其他控制器的修改冲突；配合 kstatus 执行 --wait，连 CRD 自定义资源的健康状态也能同步等准。最后 Release 状态以 Secret 形态保存在目标命名空间里，同一份 Chart 装两次就是两个完全独立的 Release，各自维护 revision 历史，互不干扰。",

  "slide-08":
    "把拉下来的 Chart 包拆开，目录结构其实非常清晰，重点帮大家区分两对最容易弄混的概念。先看 Chart.yaml 里的 version 和 appVersion：version 是这个 Chart 包自身的语义化版本号，只要改了模板或默认配置就必须递增，helm push 和安装时的 --version 认的都是它；appVersion 只是里面打包的业务应用版本，单纯做人类可读标识，而且 Helm v4 依然完全兼容 apiVersion 为 v2 的 Chart 规范。\n\n再看 Chart.lock 和 charts 目录，它们就像前端工程里的 lockfile，执行 helm dependency update 后把子 Chart 依赖版本彻底锁死，确保开发机和生产流水线装出来的依赖丝毫不差。templates 目录里除了 deployment、service、httproute 这些资源模板，还有 _helpers.tpl 专门沉淀名称截断和公共标签片段，它本身不会输出独立 YAML，另外还有安装后打印引导的 NOTES.txt 和供 helm test 冒烟验证的测试模板。\n\n记住一句工程口诀：templates 里写不变的结构骨架，values.yaml 里留可变的配置开关，一套包就能干净驱动全套环境。",

  "slide-09":
    "我们通过左侧代码看看参数究竟是怎么注进模板里的。Go Template 最常用的就是三种指令：双大括号取值、if 条件分支和 range 列表循环，大家留意左大括号后面的小横杠，那是用来吞掉多余空行和缩进的，写 YAML 模板时非常关键。\n\n配置覆盖优先级一定要记牢，从高到低依次是命令行 --set 参数，大于右侧靠后的 -f 文件，大于左侧靠前的 -f 文件，最后才是 Chart 默认 values.yaml。另外 Helm v4 还新增了多文档 Values 特性，支持在同一份文件里用三条横线分段组织复杂配置，减少零散碎片文件。\n\n这里有个线上极高频的隐蔽暗坑：传递像 1.20、00123 或 20260101 这类纯数字镜像标签时，如果直接敲 --set，解析器会把它误判成浮点数 1.2、去掉前导零甚至转成科学计数法，直接引发 ImagePullBackOff。所以凡是版本号和数字字符串，务必用 --set-string 或者在 YAML 文件里加引号。每次发布前先跑 helm template 加 --debug 离线展开预检，生产环境也严禁堆十几条 --set，所有差异老老实实进 Git 管控的 values 文件。",

  "slide-10":
    "这一页汇总的都是生产 CI/CD 和考场最高频的 Helm v4.3.3 实战命令。先看第一组 OCI 登录与发布：Helm v4 严格要求 helm registry login 只能传纯域名，比如 ghcr.io，千万别带 https:// 或子路径，否则直接报错。安装与升级推荐统一用 helm upgrade --install，它的幂等语义是 Release 不存在就执行首装、已存在就执行升级，同一套流水线脚本可以反复跑不用写分支判断；配合 --wait 和 v4 新参数 --rollback-on-failure，发布超时或失败会自动回退。\n\n为了防范镜像或 Chart 标签被恶意覆写，核心生产组件强烈建议像第二段那样用 @sha256 不可变摘要锁定拉取。再看第三组的版本历史与回滚规律：首次安装是 revision 1，升级后变成 revision 2 且 rev 1 标记为 superseded；当你执行 helm rollback 回到 revision 1 时，Helm 不会删除任何历史，而是生成全新的 revision 3，内容与 rev 1 完全一致。这种只增不改的设计和 Deployment 回滚一脉相承，保证生产审计链路全程可追溯。",

  "slide-11":
    "如果你的团队目前还在跑 Helm v3，这张迁移表一定要逐行吃透。先盯紧时间红线：2026 年 9 月 9 日 Helm v3 发布完最后一个功能小版本，到 2027 年 2 月 10 日就会彻底停止安全补丁维护，所有生产 CI/CD 流水线和 GitOps 工具都应在截止日前完成向 v4.3.3 的升级。\n\n好消息是现有 apiVersion 为 v2 的 Chart 语法完全兼容，v4 也能直接接管存量 v3 Release 历史，不会逼着你重写模板。真正会导致流水线瞬间全红的破坏性变更集中在脚本与权限上：第一，新装默认走 Server-Side Apply，存量 v3 Release 升级时保持原策略，灰度切换时可以显式加 --server-side，遇到字段归属冲突再配合 --force-conflicts；第二，--atomic 改名为 --rollback-on-failure，--force 改名为 --force-replace；第三，--wait 底层换成 kstatus 并同步校验 CRD，如果 CI 的 ServiceAccount 缺了 watch RBAC 权限就会超时卡死，升级前务必用 kubectl auth can-i watch 核验；第四，OCI 登录只认纯域名，残留的 HELM_EXPERIMENTAL_OCI 环境变量和 helm version --client 会直接报错；第五，Post-Renderer 改成了插件机制并支持 Wasm 运行时，原有本地脚本需封装为插件。\n\n平滑迁移按四步走：先装双版本跑 template 验证，再全局审计替换旧参数，核对 watch 权限，最后先测试环境后全量切换。",

  "slide-12":
    "讲完了走模板打包与版本发布路线的 Helm v4，我们再来看另一条截然不同的技术路线——完全不引入模板语法的 Kustomize，以及把二者统筹进自动化生产流程的 GitOps 持续交付闭环。\n\n如果你曾经在 Go Template 里被满屏双大括号、条件判断、管道函数和 nindent 缩进折磨到怀疑人生，或者希望业务代码评审时只看纯原生 YAML 差异，那 Kustomize 的极简设计哲学一定会让你眼前一亮。我们翻到下一页，看看它怎么靠原样声明加补丁叠加优雅搞定多环境定制。",

  "slide-13":
    "Kustomize 已经直接内置在 kubectl 里，通过 -k 参数开箱即用，它的核心哲学就是“原样声明加补丁叠加”。打开目录看，base 里放的是全环境共享的标准资源清单，每一个文件本身都是百分百合法的 Kubernetes YAML，随时可以独立审阅和校验；overlays 下面按 dev、prod 分目录存放环境差异，在 kustomization.yaml 里用 namespace、namePrefix、images 直接改写命名空间和镜像标签，再用新版统一的 patches 字段去叠加副本数和资源配额，完全不需要动 base 一行代码，Git 做 Code Review 看 diff 一目了然。\n\n这里我要重点安利一个能解决第 8 章老痛点的神技：configMapGenerator 和 secretGenerator。前面我们学过，直接修改 ConfigMap 默认不会触发 Deployment 滚动重启，而 Kustomize 的生成器会自动给生成的 ConfigMap 名字追加一串内容哈希后缀，并自动同步改写 Deployment 里的引用名。只要配置内容有一丁点改动，kubectl apply -k 就会自动触发零停机滚动更新。实验 13 Lab 3 里，大家先用 kubectl kustomize 预览最终产物，确认无误再 apply -k 落地。",

  "slide-14":
    "把 Helm v4 和 Kustomize 放在同一张矩阵里对比，选型思路马上就清清楚楚。如果你要安装 Envoy Gateway、Prometheus、cert-manager 这类第三方基础设施，或者要把自研软件标准化打包分发给外部客户，看重 OCI 生态、子 Chart 依赖和内置 revision 回滚，首选一定是 Helm v4。如果是团队内部自己的业务微服务，只需要在 dev、staging、prod 之间调副本数、资源限额和镜像标签，不想让业务开发去啃 Go Template 缩进，追求学习曲线平缓、Git diff 清晰，那 Kustomize 是不二之选。\n\n不过在真实企业生产里，最常见也最优雅的落地方式从来不是二选一，而是强强联合：用 Helm 复用上游官方标准 Chart，外层再套一层 Kustomize，通过 kustomization.yaml 的 helmCharts 字段配合 --enable-helm 参数，或者走 Helm v4 的插件化 post-renderer，叠加公司专属的节点选择器、污点容忍、安全注解或内部 NetworkPolicy。这样既不用把上游庞大的 Chart Fork 下来背上沉重的维护债，又能稳稳守住企业内部规范。",

  "slide-15":
    "打包和定制都搞定了，最后一个关键问题是：渲染好的清单怎么安全、持续地落到生产集群？传统的 Jenkins 或 GitLab CI 走的是推送式 Push 模式，在线上藏着三大隐患：外部 CI 服务器捏着高权限的集群 kubeconfig，一旦 CI 被攻破整个生产集群直接失守；有人半夜排查故障顺手 kubectl edit 改了副本数，只要 CI 不再触发就没人发现状态已经漂移；线上到底跑的哪一版，得去翻杂乱的构建日志。\n\nGitOps 拉取式 Pull 模式直接把 Kubernetes 的控制循环哲学搬到了应用交付层，守住声明式、版本化不可变、自动拉取和持续调和四大原则。大家看图里的安全边界：外部 CI 跑完单测打好镜像推到 OCI 仓，只给 Git 配置仓提一个 PR，根本不持有生产集群写权限；真正动集群的是部署在内网里的 Argo CD 或 Flux，它持续比对 Git 期望状态与集群实时状态，自动用 Server-Side Apply 同步，开启 prune 自动清理已删对象，开启 selfHeal 一旦有人手工篡改马上自动拉回。\n\n选型速记很简单：需要直观拓扑 Web UI、多团队自助和 ApplicationSet 批量编排选 Argo CD；偏爱极简轻量、纯 CRD 原生风格选 Flux。最后切记一条安全红线：敏感密码绝不能明文进 Git，必须结合 External Secrets Operator、Sealed Secrets 或 SOPS 加密入库。",

  "slide-16":
    "这一页我们把镜像构建、安全门禁、OCI 制品和 GitOps 串成完整的企业级发布全景。顺着一到五步看：第一步 CI 多阶段构建出带不可变标签和 SBOM 的业务镜像；第二步经过 Trivy 漏洞扫描和 Cosign 签名；第三步将签名后的镜像连同跑完 helm lint 和 package 的 Chart 一并推入私有 Harbor OCI 仓，记下不可变 Digest；第四步 CI 自动向 Git 配置仓提 PR 修改目标环境的 values；第五步集群内的 Argo CD 或 Flux 监听到合入后自动拉取调和。\n\n多环境推进上，dev 自动同步最新提交，staging 跑集成验收，prod 必须走严格 PR 审批并锁死固定版本号或 @sha256 摘要，生产环境严禁使用 latest 这种移动靶标签，否则出故障连回滚都复现不了。安全底线非常明确：CI 侧用 OIDC 短时免密签发制品、绝不拿集群写凭据；部署端只读拉取并配合准入策略校验签名，彻底掐断供应链投毒和横向渗透路径。",

  "slide-17":
    "我们来用一分钟把第 17 章的交付工具链收个口。整章的起点是裸 YAML 重复、无法参数化和缺乏原子回滚的三大痛点，核心解法就是把不变的结构和变化的环境差异彻底剥离。\n\nHelm v4.3.3 以 OCI 一等公民、默认 Server-Side Apply、kstatus 就绪检测和可追溯的 revision 历史扛起了应用打包与发布，还在用 Helm v3 的团队切记在 2027 年 2 月 10 日停服前完成参数重命名、OCI 纯域名登录和 RBAC watch 权限迁移；Kustomize 靠无模板的 base、overlay 和 configMapGenerator 哈希机制优雅搞定内部多环境定制，生产里常和 Helm 强强联合；最上层交给 Argo CD 或 Flux 驱动拉取式 GitOps 闭环，终结 CI 高权限风险和手工漂移。\n\n大家课后抓紧把实验 13 敲完，下一章我们进入第 18 章 WordPress 综合实战，把全书核心机制真正总装上线，并揭开 CRD 与 Operator 的底层奥秘。",

  "slide-18":
    "最后用这六道思考题快速自检一下今天的吸收效果。第一题，Chart 是静态安装包、Release 是集群运行实例、OCI 仓库是现代分发中心，同一份 Chart 安装两次只要名字或命名空间不同，就会生成两个互不干扰的独立 Release，各自拥有独立版本号；第二题，values 优先级是命令行 --set 最高，依次覆盖右侧 -f、左侧 -f 和内置默认 values.yaml，传纯数字标签一定用 --set-string 防浮点或科学计数法坑。\n\n第三题，helm template 在本地离线展开 YAML 提前抓模板语法和缩进错，而 --dry-run=server 会连 API Server 校验 Schema 和准入策略；第四题，打包分发和装第三方组件选 Helm，内部多环境轻量定制选 Kustomize，生产里常用 helmCharts 加补丁组合复用上游 Chart 而不魔改；第五题，Helm v3 迁往 v4 最容易弄红 CI 流水线的四个点就是 OCI 纯域名登录、post-renderer 插件化、kstatus 缺 watch 权限，以及 --atomic、--force 改名和旧环境变量移除；第六题，GitOps 的 Pull 模式把集群写凭据锁在内网，并用持续调和消除手工漂移。\n\n提醒备考 CKA 的同学，考场遇到 Helm 题先跑 helm version 确认版本，还可以直接查白名单 helm.sh/docs。第 17 章至此结束，我们下一章见。"
};
