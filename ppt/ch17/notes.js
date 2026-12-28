"use strict";

module.exports = {
  "slide-01":
    "【讲解要点】前面 16 章我们都在手写裸 YAML 理解底层原理，从第 17 章开始正式切入生产级应用交付体系。本章基于 2026-12 实测基线——Kubernetes v1.38 与 Helm v4.3.3，贯通 Helm 打包、Kustomize 差异定制和 GitOps 持续交付闭环。\n【互动/举例】可以问学员：“如果一套微服务有 15 份 YAML、要发 4 套环境，你们团队现在怎么管？”顺势引出交付工具链的必要性。\n【建议时长】2 分钟｜过渡：先看本章 6 项学习目标，理清打包、定制与调和的分工。",

  "slide-02":
    "【讲解要点】6 条目标层层递进：先认清裸 YAML 痛点与工具分工，再吃透 Helm v4.3.3 的 OCI 渲染模型和 v3 迁移避坑，接着掌握 Kustomize 无模板覆盖，最后上升到 Argo CD/Flux 拉取式 GitOps 与企业级签名发布流程。\n【实验衔接】本章配套实验 09 Lab 6 与实验 13，实验 13 会完整实操 Helm v4.3 打包升级回滚以及 kubectl apply -k，学完理论立刻动手最容易吃透。\n【建议时长】2 分钟｜过渡：先从第一小节切入——为什么裸 YAML 在生产多环境下一定撑不住？",

  "slide-03":
    "【讲解要点】本节只回答一个架构问题：为什么“能跑通”的手写 YAML 不能直接拿来做企业级交付。核心思想是一句话——把“不变的应用拓扑结构”和“随环境变化的配置差异”彻底解耦。\n【互动/举例】对比写代码：不会把开发、测试、生产三套数据库地址硬编码进三份几乎一样的源码里，配置基础设施同样需要抽象与版本化。\n【建议时长】1 分钟｜过渡：具体拆解裸 YAML 管理暴露出的三大痛点。",

  "slide-04":
    "【讲解要点】三大痛点是递进恶化的：先是复制粘贴带来大量重复和配置漂移；其次原生 YAML 缺乏变量与条件抽象，无法按环境参数化；最致命的是没有“应用包”和 Release 概念，上线出了问题根本无法把十几个关联对象作为一个整体原子回滚。\n【互动/举例】预告第 18 章 WordPress 实战仅一个博客就涉及 Secret、PVC、StatefulSet、Deployment、Service、Gateway、HTTPRoute、HPA、PDB 等十余份清单，多环境全靠手工维护必然出错。\n【建议时长】2 分钟｜过渡：既然裸 YAML 不够用，Helm、Kustomize 和 GitOps 各自负责哪一段？看下页定位表。",

  "slide-05":
    "【讲解要点】读表要帮学员破除“三选一”的误区：Helm v4 是包管理器，管打包、分发和 Release 版本生命周期；Kustomize 是纯 YAML 补丁引擎，专治多环境差异；GitOps 则是把交付做成集群内持续控制循环，三者是上下游协作而非互斥。\n【避坑/CKA 提示】2026–2027 新版 CKA 域 1 已明确考察 Helm 与 Kustomize 实操，考场最常考的是安装升级回滚与 kubectl apply -k，务必结合实验 13 练熟。\n【建议时长】3 分钟｜过渡：分工明确后，进入第二小节，深度解剖包管理器 Helm v4。",

  "slide-06":
    "【讲解要点】本节聚焦 Helm v4.3.3 的架构跃迁：OCI 仓库升级为一等公民、默认切换 Server-Side Apply 提交引擎、引入 kstatus 增强就绪判定，同时重点梳理 Helm v3 将于 2027-02-10 EOL 带来的迁移清单。\n【避坑/CKA 提示】很多老教程还停留在 Helm v3 甚至 v2 时代，参数直接抄进 Helm v4 会报错，听这节时务必盯紧 v4 的新参数和默认行为变化。\n【建议时长】1 分钟｜过渡：先通过全流程架构图，看懂一个 OCI Chart 如何变成集群里的运行负载。",

  "slide-07":
    "【讲解要点】看图按 ① 到 ⑦ 走完完整生命周期：从 OCI Registry 拉取并解包 Chart，按优先级叠加 values 后经 Go 模板引擎渲染成纯 YAML；Helm v4 默认通过 Server-Side Apply 提交 API Server，并用 kstatus 追踪包含 CRD 在内的资源就绪态，最后把 Release 版本历史存为目标命名空间的 Secret。\n【避坑/CKA 提示】记住两个生产习惯：一是 Chart 与镜像共用 OCI 仓库和 Cosign 签名，告别传统 index.yaml 并发冲突；二是任何变更前先跑 helm template 或 --dry-run=server 预检渲染结果。\n【建议时长】4 分钟｜过渡：拉下来的 Chart 包里究竟长什么样？下一页拆开目录看结构。",

  "slide-08":
    "【讲解要点】解剖目录时重点区分容易混淆的两对概念：Chart.yaml 里的 version 是 Chart 包自身版本，appVersion 是所打包业务应用的版本；Chart.lock 和 charts/ 类似前端的 lockfile，锁死子 Chart 依赖防止今天装成功、明天装崩掉。_helpers.tpl 用来沉淀公共标签与命名片段。\n【互动/举例】可以强调一句口诀：“templates 里写不变的结构骨架，values.yaml 里留可变的配置开关”，这样一份 Chart 就能干净利落地驱动 dev、staging、prod 三套环境。\n【建议时长】3 分钟｜过渡：values 里的参数是怎么注入模板、又有哪些类型暗坑？看下一页。",

  "slide-09":
    "【讲解要点】左侧代码展示了模板占位符如何被 values-prod.yaml 覆盖并渲染出最终 YAML。讲解右侧重点强调两条工程规则：一是覆盖优先级从右到左递增，命令行 --set 最高但最不利于审计；二是 YAML 弱类型解析容易把纯数字版本号转成科学计数法或去前导零，必须用 --set-string 兜底。\n【避坑/CKA 提示】排障模板缩进或空指针报错时，离线执行 helm template --debug 是最快定位手段；生产环境严禁堆十几个 --set，差异全进 Git 管控的 values 文件。\n【建议时长】3 分钟｜过渡：原理摸清了，下一张直接看 Helm v4.3.3 的高频实战命令与回滚机制。",

  "slide-10":
    "【讲解要点】这一页命令直接按生产 CI/CD 标准编写：登录 OCI 仓只能传纯域名 ghcr.io 禁止带 https://；helm upgrade --install 配合 --rollback-on-failure 和 --wait 实现幂等发布与失败自动回退；生产拉包推荐用 @sha256 摘要锁定防 Tag 被覆盖。\n【实验衔接】实验 13 会完整操作这组命令，注意观察 revision 变化规律：从 rev 2 回滚到 rev 1 后会生成全新的 rev 3（内容等同 rev 1），这种只增不改的设计保证了全程可审计。\n【建议时长】3 分钟｜过渡：老项目还在用 Helm v3？下一页把 2027-02 EOL 前必须改的迁移点一次讲清。",

  "slide-11":
    "【讲解要点】这张迁移表是升级 Helm v4.3.3 的排雷清单，逐行点透四大破坏性影响：默认 SSA 大幅降低与 HPA/控制器的字段冲突；--atomic/--force 改名 --rollback-on-failure/--force-replace；--wait 切换 kstatus 后会校验 CRD，CI 的 ServiceAccount 若缺 watch 权限会直接卡死；OCI 登录去协议前缀、Post-Renderer 改插件化。\n【避坑/CKA 提示】好消息是现有 apiVersion: v2 的 Chart 语法完全兼容，迁移前优先全局检索 CI 流水线里的旧 Flag 和 HELM_EXPERIMENTAL_OCI 环境变量，避免升级当天流水线全红。\n【建议时长】4 分钟｜过渡：讲完模板化的 Helm，再看走“无模板声明式补丁”路线的 Kustomize 与 GitOps。",

  "slide-12":
    "【讲解要点】如果说 Helm 擅长把复杂软件“打包给别人用”，Kustomize 则擅长把自有业务“按环境干净定制”，而 GitOps 则是把两者渲染出的期望状态自动落地并防止手工漂移。本节把这三块拼成现代交付闭环。\n【互动/举例】可以提问：“你是否讨厌在 YAML 里写满双大括号和缩进函数？”Kustomize 正是为此诞生的原生方案。\n【建议时长】1 分钟｜过渡：先看 Kustomize 的 base 与 overlay 目录组织方式。",

  "slide-13":
    "【讲解要点】讲解目录结构时突出“原样 YAML”的优雅：base 里的每个文件本身就是合法清单，overlays 里的 dev 和 prod 只通过 patches、images 和 namespace 叠加差异，代码评审做 diff 一目了然。特别点出 configMapGenerator 的内容哈希机制——配置一改名字后缀就变，Deployment 自动触发滚动更新，彻底避开 ConfigMap 热更新滞后坑。\n【实验衔接】Kustomize 已内置在 kubectl 中，实验 13 Lab 3 会练习先用 kubectl kustomize 预览渲染结果，确认无误再用 kubectl apply -k 提交集群。\n【建议时长】3 分钟｜过渡：Helm 和 Kustomize 到底什么时候用谁、怎么强强联合？看下一页选型矩阵。",

  "slide-14":
    "【讲解要点】对照 6 个维度帮学员建立清晰选型直觉：需要跨团队分发、管理子依赖和内置 revision 回滚（比如安装 Envoy Gateway、Prometheus、MySQL）首选 Helm v4；内部业务服务多环境微调副本、镜像和注解首选 Kustomize，学习成本最低且零模板侵入。\n【互动/举例】分享大厂常见组合拳：用 Helm 引用上游官方 Chart，外层套一层 Kustomize patches 注入公司统一的监控注解、安全上下文或内部镜像仓库地址，既不魔改上游 Chart 又守住企业规范。\n【建议时长】3 分钟｜过渡：配置管好了，怎么安全、自动地同步到生产集群？看 GitOps 拉取式闭环。",

  "slide-15":
    "【讲解要点】看架构图重点对比“集群外”和“集群内”的信任边界：传统 Push 模式要求外部 CI 持有集群高权限 kubeconfig，一旦泄露全盘皆失，且有人手工 kubectl edit 造成配置漂移也无人感知；GitOps 把 Argo CD 或 Flux 放进集群内主动 Pull Git 和 OCI 仓库，用持续 Diff、SSA Sync 和 Self-Heal 把声明式控制循环延伸到应用交付层。\n【互动/举例】顺带一句话区分选型：需要直观 Web UI、多团队 SSO 权限展示选 Argo CD；偏爱纯声明式轻量组件、深度贴合 GitHub Actions 工作流选 Flux。\n【建议时长】4 分钟｜过渡：把镜像构建、安全扫描、OCI 制品和 GitOps 串起来，就是下一页的企业级发布全景。",

  "slide-16":
    "【讲解要点】沿着 ① 到 ⑤ 走通完整软件供应链：CI 多阶段构建产出不可变 SHA 镜像，经 Trivy 漏洞扫描与 Cosign 签名后连同 Chart 一并推入 Harbor OCI 仓；CI 不直连集群，只自动提 PR 更新 Git 里的 values；集群内 Argo CD/Flux 监听到合并后拉取同步。下方明确 dev、staging、prod 的差异化门禁策略。\n【避坑/CKA 提示】强调安全底线：生产环境严禁使用 latest 标签，必须用固定版本加 Digest 锁定；CI 侧用 OIDC 短时免密签发制品，集群侧只读拉取加准入校验，彻底切断横向渗透路径。\n【建议时长】3 分钟｜过渡：用一页小结把第 17 章的工具链逻辑收口定型。",

  "slide-17":
    "【讲解要点】串讲 6 条核心主线：裸 YAML 痛点倒逼结构与差异分离；Helm v4.3.3 以 OCI、SSA、kstatus 和 revision 历史完成打包发布；牢记 2027-02-10 Helm v3 EOL 迁移项；Kustomize 靠 base/overlay 与哈希生成器搞定环境定制；GitOps 以 Pull 模式终结凭据泄露与配置漂移。\n【实验衔接】提醒学员尽快完成实验 13 的 Helm v4.3 与 Kustomize 实操，下一章 WordPress 全流程实战将把全书组件真正总装上线。\n【建议时长】2 分钟｜过渡：最后用 6 道思考题做课堂快速自检。",

  "slide-18":
    "【讲解要点】带学员快速点拨 6 题核心答案要点：同一 Chart 安装两次会生成两个独立的 Release 互不干扰；values 优先级以 --set 最高且纯数字用 --set-string；helm template 离线查渲染语法而 --dry-run=server 连 API Server 校验准入与 Schema；v4 四大 CI 破坏点聚焦 SSA/参数改名/kstatus watch 权限/OCI 纯域名。\n【避坑/CKA 提示】考场遇到 Helm 或 Kustomize 题目先跑 helm version 确认版本再查白名单 helm.sh/docs，切勿盲抄旧参数。\n【建议时长】3 分钟｜收尾：第 17 章至此完成，请通过实验 13 巩固交付工具链；下一章进入第 18 章 WordPress 综合实战与 Operator 原理。"
};
