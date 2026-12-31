"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到第 22 章《平台扩展与 GitOps 持续交付》。上一章我们刚刚学完 Helm v4 与 Kustomize，解决了怎么把应用打包、参数化并按环境渲染的问题。这一章我们要把 Kubernetes 最核心的设计哲学——声明式 API 加上持续调和循环——再往上推进一步：一方面用 CRD 和 Operator 把数据库备份、证书续期、网关路由这些复杂的领域运维固化成集群原生对象；另一方面用 GitOps 把应用交付从一次性的外部推送，升级为集群内部持续拉取、审计和自动纠偏的闭环。这两块合在一起，就是今天云原生平台工程最核心的骨架。",

  "slide-02":
    "我们先看一下这一章的五项学习目标。第一，要能说清为什么原生资源不够用，分得清脚本、Helm、Operator 和 GitOps 各自解决哪一层的问题。第二，要吃透 CRD 的核心结构，包括 openAPIV3Schema、多版本 served 和 storage 约束、短名、打印列以及 status 子资源。第三，要能顺畅画出 Operator 的调和循环，讲清成熟度五级模型和 Helm 的分工。第四，要掌握 OpenGitOps 四大原则、Push 和 Pull 的本质差异、Argo CD 核心架构以及它和 Flux 怎么选型。第五，要能独立排查三类线上最高频的故障：CRD Schema 变更冲突、Finalizer 卡住 Terminating，以及 Argo CD 开启 selfHeal 后反复 OutOfSync。",

  "slide-03":
    "我们先进入第一部分，聊聊平台扩展的基石：怎么从 Kubernetes 的内置对象一路走到自定义资源 CRD。这一部分我们重点搞懂三个问题：内置资源到底卡在什么边界、四层抽象怎么各司其职，以及一份生产级 CRD 应该怎么写、怎么演进才不会踩雷。",

  "slide-04":
    "大家先想一想日常工作里最常听到的三类需求：业务说给我一套高可用 MySQL，每天凌晨两点全量备份、保留七天、主库挂了自动切换；安全团队说给域名自动签发 TLS 证书，到期前三十天无感续期；发布团队说把四十个微服务跟 Git 的 main 分支死死对齐，谁要是手工改坏副本数几秒内自动拉回来。如果硬靠 Pod、Deployment、Service 这些内置资源去拼，这些运维逻辑只能散落在外部 Shell 脚本或者 DBA 的备忘录里，既没有统一校验，也无法自愈。所以我们要把四层抽象理清楚：最底层是脚本和命令式工具，触发一次干完就退出；往上是 Helm 和 Kustomize，解决资源打包复用和环境差异，但命令执行完同样没有常驻大脑；再往上是 CRD 加 Operator，让控制器七乘二十四小时常驻集群替你管领域运维；最顶层是 GitOps，以 Git 作为唯一事实源，持续比对并消除配置漂移。其实归根结底，内置的 Deployment Controller、Envoy Gateway 和 Argo CD，底层全都是同一套“声明式 API 加控制循环”在不同抽象层的复用。",

  "slide-05":
    "那什么叫 CRD 呢？简单说，就是不改一行 Kubernetes 源码、不重启控制平面，直接向 kube-apiserver 注册一个“新名词”。一旦注册成功，这个自定义资源立刻享有和 Pod 一模一样的待遇：统一的 REST 接口、RBAC 权限控制、Audit 审计日志、Watch 事件流和 etcd 存储。大家看左边的 Backup 示例，记住五个关键设计点。第一，metadata.name 必须严格写成复数名点组名，也就是 backups.db.example.com。第二，shortNames 可以定义简短别名，比如 bk，以后敲 kubectl get bk 特别顺手；additionalPrinterColumns 可以定制表格列，不然默认只显示名称和创建时间。第三，subresources 下的 status 块是生产黄金规范，它把用户修改的 spec 和控制器上报的 status 拆成两条独立通道，既防止改 spec 冲掉状态，也能精细配置权限。第四，openAPIV3Schema 在所有对外版本里都是必填的，缺字段或越界值在写进 etcd 之前就会被 API Server 直接挡在门外，default 还能自动补默认值。第五，应用完 CRD 一定要检查两个状态条件：NamesAccepted 为 True 代表没有重名冲突，Established 为 True 代表 API Server 已经建好路由可以正常收发数据。",

  "slide-06":
    "实际做平台演进时，CRD 不可能一辈子停在 v1alpha1，总会升到 v1beta1 再到 v1。这时候记住多版本演进的黄金法则：served 为 true 表示允许客户端通过这个版本路径读写，过渡期可以同时开好几个；但 storage 为 true 表示真正落盘进 etcd 的唯一持久化版本，整个 CRD 里严格只允许有一个版本为 true。如果新旧版本字段结构不兼容，还得配 Conversion Webhook 做跨版本翻译。再看右上角的 CEL 校验，静态 Schema 只能管单个字段的类型和上下界，但有了 x-kubernetes-validations，我们不用再写厚重的 Validating Webhook，直接在 CRD 里用几行表达式就能实现“保留超过 30 天禁止用 local-path”这种跨字段规则，还能用 self 等于 oldSelf 把某个字段锁成创建后不可修改。左下角也顺便帮大家做个选型：百分之九十五的场景都推荐用 CRD，只要一份 YAML 就托管进 etcd；只有像 metrics-server 这种高频瞬态指标流或者要对接自定义后端存储的场景，才考虑开发成本高得多的 Aggregated API Server。最后盯紧底部的生产红线：千万不要随便敲 kubectl delete crd，那会瞬间级联销毁全集群所有命名空间下的同类型对象；升级的时候也务必坚持“先升 CRD，再升控制器”的顺序。",

  "slide-07":
    "讲清楚了 CRD，我们进入第二部分：Operator 调和循环与生态分工。很多人刚学完 CRD 会以为提交了一份 Backup YAML 集群就会自动备份，其实完全不会——CRD 只是一张存进 etcd 的表结构，真正干活的大脑是常驻运行的自定义控制器，也就是 Operator。",

  "slide-08":
    "这一页是整章最核心的原理图，大家顺着数据流从上往下看。用户提交一份自定义资源 CR，kube-apiserver 先做 OpenAPI 和 CEL 强校验，通过后写入 etcd 并推送 Watch 事件流。下方绿色框里就是通常用 Go 语言加 controller-runtime 开发的 Operator 控制器 Pod，它内部严格跑着四个环节。第一步是 Informer 里的 Reflector，它用 List 加 Watch 长连接把 CR 和子资源缓存到本地内存里，避免控制器傻乎乎地每秒轮询压垮 API Server。第二步是 Event Handler，负责过滤出真正关心的增删改事件。第三步是 WorkQueue 限速去重队列，特别关键的设计是队列里只存 namespace 加 name 这个字符串 Key，不存完整对象快照，这样同一个对象短时间变十次也只会去重合并成一次任务，而且真正执行时一定能读到最新数据。第四步是 Reconcile 调和函数，它读出最新期望状态 spec，查一下集群子资源或外部云 API 的实际状态，算出差异就去创建、更新或修复，最后通过独立的 status 子资源把健康状况写回给 API Server。如果碰到外部接口抖动或者后端还没准备好，不要死循环卡住线程，直接返回 RequeueAfter 丢回队列做指数退避重试。",

  "slide-09":
    "大家以后无论是自己写 Operator 还是排查线上第三方 Operator，都要牢记 Reconcile 的三大黄金法则。第一条叫面向状态，也叫 Level-triggered，也就是说哪怕控制器挂了重启、中间漏掉了十次变更事件，只要醒来重新读一遍当前实际状态跟期望状态比对，照样能准确收敛。第二条叫严格幂等，同一个 CR 连续调和一次和调和一百次，最终集群里的结果必须完全一样，绝不能越调和建出越多重复冲突的 Job 或云盘。第三条叫快速失败与退避重试，把真实报错原因写进 status.conditions 里让运维看得明白。紧接着看下面第四张卡片：Finalizer。Kubernetes 内置的 ownerReferences 垃圾回收只能删集群里面的子资源，管不住云上的负载均衡、DNS 记录或者对象存储桶。所以 Operator 会给 CR 挂一个 metadata.finalizers 标记；你执行删除后对象会先停在 Terminating 状态，等控制器把外部资源安全清干净、再亲自把 Finalizer 摘掉，API Server 才会真正从 etcd 里抹掉这条记录。看右边这块标准的 status.conditions 结构，排查任何 CR 故障的第一步就是盯住这几个字段：status、reason、message，还有一个特别容易忽略的 observedGeneration——如果它小于 metadata.generation，说明控制器压根还没调和到你刚刚提交的新版本。",

  "slide-10":
    "社区把 Operator 的自动化深度分成了五个成熟度等级。Level 1 基础安装和 Level 2 无缝升级其实 Helm 也能轻松胜任；真正拉开差距是从 Level 3 全生命周期开始，比如 MySQL 和 CloudNativePG Operator 能自动做主从切换、备份与恢复；到了 Level 4 深度洞察，像 Prometheus Operator 能动态发现监控目标与告警规则并热加载；最高级 Level 5 自动驾驶，甚至能按负载自动调参、扩缩和异常自愈。所以左下角这句话大家一定要记牢：Helm 管的是部署态，解决“怎么装上去和升级版本”，执行完就退出；Operator 管的是运行态，解决“装上去之后怎么七乘二十四小时自我运维”，常驻控制循环。生产里最标准的黄金搭档，就是先用 Helm 把 Envoy Gateway、cert-manager、Prometheus Operator 或 External Secrets Operator 这些控制器装进集群，然后业务团队再通过声明一个个 CR 对象，让它们自动把路由下发、证书续期、指标采集和密钥同步全干完。",

  "slide-11":
    "搞懂了平台扩展里的 CRD 和 Operator，我们进入第三部分：GitOps 声明式持续交付闭环。其实 GitOps 并不是什么黑科技，它就是把刚刚讲的“声明式加调和循环”理念，搬到了应用发布和配置交付这一层。",

  "slide-12":
    "我们先对比一下传统的推送式 CI/CD 和拉取式 GitOps。左边的传统 Push 模式，Jenkins 或 GitLab CI 构建完镜像，直接拿着集群高权限的 kubeconfig 往生产环境里敲 kubectl apply。这在生产里有三个大坑：第一，攻击面太大，外部 CI 服务器握着 cluster-admin 凭据，一旦 CI 被攻破，整个生产集群就跟着沦陷；第二，状态漂移无人察觉，如果有人半夜登录跳板机手工改了副本数，只要不重跑流水线，线上就和 Git 彻底脱节，下次正常发版还会把热修悄悄覆盖掉；第三，审计和回滚割裂，想知道线上到底跑着哪份配置，得翻遍 CI 日志拼凑真相。右边的 Pull 式 GitOps 用 OpenGitOps 四大原则根治了这些问题：第一，声明式，所有应用、路由、配额都写成清单；第二，版本化且不可变，Git 是唯一事实源，每次变更走 PR 审批，出事回滚只需一次 git revert；第三，自动拉取，集群内部的控制器主动去 Git 或 OCI 仓库拉取清单，外部 CI 完全不需要持有任何生产集群写凭据；第四，持续调和，一旦发现集群实际状态和 Git 对不上报 OutOfSync，立刻告警或者按 selfHeal 自动拉回。",

  "slide-13":
    "来看 Argo CD 的核心架构图，这是我们本课程的 GitOps 实操主线。外部流程很简单：开发者提 PR，CI 流水线跑单测、构建镜像推到 OCI 仓库，然后更新 Git 配置仓库里的镜像 Tag，到这里 CI 的权限就彻底结束了。真正的魔法发生在集群内部的 argocd 命名空间里：Repo Server 负责拉取 Git 或 OCI 仓库，并调用 Helm 或 Kustomize 把清单渲染成纯 YAML；Application Controller 是最核心的调和大脑，它把渲染出来的期望状态跟集群实际状态做持续比对——Argo CD v3.6 默认启用了 Server-Side Diff，和 Helm v4 的服务端应用契合度极高，准确度也大幅提升——一旦发现漂移就自动执行 Sync 和自愈；旁边的 Redis 用来缓存渲染清单和资源状态加速比对；API Server 则对外提供漂亮的 Web 看板、CLI 和 SSO 鉴权。底部我也帮大家总结了五个组件的排障口诀：同步卡住或没自愈先查 app-controller 日志，拉仓鉴权或 Helm 渲染报错查 repo-server，登录异常查 argocd-server，内存爆高查 redis，多集群模板没展开查 applicationset。",

  "slide-14":
    "非常有意思的是，在 Argo CD 里每一个受管应用本身就是一份 Application 自定义资源，这又回扣了本章“万物皆 CRD 加 Operator”的主题。大家看左边的 YAML：source 指定 Git 仓库和路径，destination 指定目标集群和命名空间，syncPolicy 里的 automated 打开 prune 和 selfHeal，删了 Git 文件自动清理集群孤儿资源，有人手工改坏线上配置自动拉回；下面的 ServerSideApply 为 true 则和 Helm v4 以及 Kubernetes v1.38 保持一致。当集群里有五十个微服务时，千万别手工逐个 apply，而是用右下角这种与业务代码仓解耦的 gitops-config 仓库结构，放一个根应用指向 bootstrap 目录，实现一键拉起全套平台的 App-of-Apps 模式，或者用 ApplicationSet 按目录和集群标签批量生成。再看右上角的选型表：Argo CD 和 Flux 都是 CNCF 毕业项目，如果你需要直观的 Web UI、拓扑看板和跨多集群集中管理，首选 Argo CD；如果你追求极致轻量、纯 CLI 加 CRD 组合以及每集群独立自治，就选 Flux。最后千万盯紧底部的安全红线：Git 是共享历史仓库，严禁把任何明文 Secret 提交进去，一定要配合 External Secrets Operator、Sealed Secrets 或者 SOPS。",

  "slide-15":
    "这一页我们总结了三个生产里踩坑频率最高的真实排障微案例。第一个是升级大体积 CRD 时报错 may not be removed 或者注解超过 262144 字节。根因是旧的客户端 apply 把整份 CRD 塞进了 last-applied-configuration 注解里超限了，或者升级时直接删掉了仍标记为 storage 为 true 的旧版本。解法很简单：大 CRD 升级一律加 --server-side 和 --force-conflicts 走服务端应用，多版本切换时先保留旧版本并把它的 storage 改成 false，确认 storedVersions 里清理干净再退役。第二个是删命名空间或者 CR 十几分钟还卡在 Terminating，多半是对象挂着 metadata.finalizers，但负责清理外部资源的 Operator Pod 早就被删掉或者崩溃了。正确顺序是先恢复对应的控制器让它自动清理完并摘除标记；只有在百分之百确认外部资源已手动清理干净时，才把 patch finalizers 为 null 当成最后兜底手段。第三个是 Argo CD 明明开了 selfHeal，看板上却一直反复闪烁 OutOfSync，这就是典型的“双控制器打架”：Git 里写死了 spec.replicas 为 2，结果高峰期 HPA 扩到了 5，Argo CD 立刻压回 2，HPA 又扩到 5。根治方法是从 Git 的 Deployment YAML 里直接删掉 spec.replicas，把副本控制权唯一交给 HPA；如果是 Webhook 自动注入的字段，就在 Application 里配上 ignoreDifferences。",

  "slide-16":
    "最后我们来快速收一下第 22 章的重点。这一章我们把 Kubernetes 从“管容器”拓展到了“管整个平台”：CRD 负责注册新资源并守住 Schema 和 CEL 校验底线，Operator 用 Informer、WorkQueue 和幂等 Reconcile 循环实现运行态自治，Helm 管好部署态装包升级；GitOps 则用 OpenGitOps 四大原则把外部高权限 Push 变成集群内部安全 Pull 与漂移自愈。课后大家一定要去跑一下实验 22 的四个实验：Lab 1 盘点并解读集群里已有的内置 CRD，Lab 2 亲手注册 Backup CRD 并测试 API Server 怎么拦截非法请求，Lab 3 观察 Envoy Gateway 的调和日志和故障自动收敛，Lab 4 轻量装上 Argo CD 亲眼看看手工改坏副本数后怎么被 selfHeal 一秒拉回。做好这一章的积淀，下一章第 23 章我们就进入综合实战，把前面二十二章学到的所有核心机制总装成一个安全合规的生产级 WordPress 站点。我们下章见。"
};
