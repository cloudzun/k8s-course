"use strict";

module.exports = {
  "slide-01":
    "【讲解要点】开场先拉齐安全版图：第 11 章解决了“你是谁”和“你能干啥”（认证与 RBAC），但即便合法运维拿到了创建 Pod 权限，也可能误配特权容器打穿宿主机。本章聚焦第三道门——准入控制与容器加固，贯穿 v1.38 下的 PSA、原生 CEL 策略与 Cosign 供应链闭环。\n【互动/举例】可以反问学员：如果研发有权限创建 Pod，谁来拦住他随手加的 privileged: true 或 :latest 镜像？引出“有权限不等于合规”。\n【建议时长】1.5 分钟｜过渡：先看本章 7 条学习目标，明确今天要拿下的核心能力。",

  "slide-02":
    "【讲解要点】快速过一遍目标，把 7 条串成两条主线：一是平台侧的“强约束”（准入流水线、PSA 三级标签、原生 CEL 策略），二是工作负载侧的“自加固”（SecurityContext 字段、私有镜像凭据与供应链）。提醒学员重点记住“自觉与强制”的配合逻辑，这是贯穿 CKA 域 1/3 的核心考点。\n【实验衔接】本章配套实验 09 的 Lab 7 和 Lab 8，待会大家会亲手验证容器内 root 风险并给命名空间打上 PSA 标签。\n【建议时长】1 分钟｜过渡：先走进第一小节，打开 API Server 的第三道门——准入控制。",

  "slide-03":
    "【讲解要点】这一页起承上启下作用。帮助学员把前面零散现象连成线：第 7 章没写 requests 却自动补上了值、超额创建 Pod 直接报 Forbidden，背后不是调度器干的，而是在对象写入 etcd 前由准入控制完成的。\n【互动/举例】类比机场安检：认证查身份证、授权看登机牌，准入则是 X 光机开箱检查——违禁品直接扣下，缺行李牌还能帮你补打一张。\n【建议时长】1 分钟｜过渡：我们用一张架构图，把请求穿过 API Server 第三道门的完整顺序看透。",

  "slide-04":
    "【讲解要点】带学员从左到右读图，强调三个关键节点：Mutating 先改、Schema 校格式、Validating 后判。重点讲透底层因果——必须“先改后校”，因为如果 LimitRange 还没补默认 limits，后面的 ResourceQuota 或策略引擎就会看到空值而误判；同时 Schema 校验夹在中间，防止变更插件改出非法字段。\n【避坑/CKA 提示】只要任一准入插件拒绝，请求立刻返回 403 Forbidden 且绝不落盘 etcd；v1.38 生产推荐 PSA + CEL 优先，按需再挂外部 Webhook。\n【建议时长】3 分钟｜过渡：放大看 Mutating 与 Validating 两类控制器的具体分工。",

  "slide-05":
    "【讲解要点】表格看似简单，但要破除一个常见误区：不是每个准入插件都非此即彼，像 LimitRange 这样既能补默认值又能拦超限的插件，本质上同时注册了 Mutating 和 Validating 两个阶段，API Server 会按阶段分别调用。\n【避坑/CKA 提示】排障时看到 exceeded quota、violates PodSecurity 等 403 报错，第一时间就能断定卡在 Validating 准入阶段，不用去查节点或调度器日志。\n【建议时长】2 分钟｜过渡：下面汇总我们全课程已接触过的常见内置准入控制器，做一次知识汇聚。",

  "slide-06":
    "【讲解要点】把第 7、11、12 章打通：LimitRange 管单 Pod、ResourceQuota 管命名空间总量、ServiceAccount 插件自动注入默认 SA 与卷挂载，NamespaceLifecycle 则防止在 Terminating 命名空间里继续塞入孤儿对象。让学员体会 Kubernetes 插件化设计的统一性。\n【互动/举例】提问：删一个命名空间卡在 Terminating 时，再往里 apply Pod 为什么立刻被拒？答案正是 NamespaceLifecycle 在起作用。\n【建议时长】2 分钟｜过渡：看懂了准入舞台，下面请出今天最核心的内置主角——Pod Security Admission。",

  "slide-07":
    "【讲解要点】先交代历史演进：旧版 PSP（PodSecurityPolicy）因绑定 RBAC 逻辑晦涩且难以灰度，已在 v1.21 弃用、v1.25 彻底移除；PSA 改用命名空间标签驱动，零 CRD、内置在 apiserver 进程内，大幅降低运维心智负担。\n【避坑/CKA 提示】CKA 考题和面试偶尔会拿 PSP 当干扰项，记住 v1.38 环境中一律使用 PSA 命名空间标签，三个级别配三个动作。\n【建议时长】1.5 分钟｜过渡：这三个安全级别具体拦什么？下页用一张对比表讲清楚。",

  "slide-08":
    "【讲解要点】讲透分级设计背后的工程权衡：privileged 留给 CNI、CSI 等系统基础设施命名空间；baseline 封堵最危险的宿主机越权面（特权容器、hostPath、hostNetwork/PID/IPC），对普通业务几乎零改造即可上线；restricted 则在 baseline 之上强制非 root、丢弃全部能力与 seccomp，适合核心多租户。\n【互动/举例】举反例：如果直接给 kube-system 打 restricted，Calico 和 kube-proxy 立刻全挂，因为网络插件必须碰宿主机网络栈。\n【建议时长】2.5 分钟｜过渡：表格里 restricted 提到一个容易被忽略的硬性字段——seccompProfile，单独展开看它防什么。",

  "slide-09":
    "【讲解要点】从内核视角解释 seccomp：Linux 提供三百多个系统调用，普通 Web 容器根本用不到 mount、kexec_load 或未授权 ptrace。配置 RuntimeDefault 意味着启用 containerd 内置白名单过滤，即便业务代码被远程执行，攻击者也难以借高危 syscall 逃逸宿主机。\n【实验衔接】实验 09 Lab 8 会实测 restricted 命名空间下漏写 seccompProfile.type: RuntimeDefault 时的拦截报错，顺带对比默认的 Unconfined 状态。\n【建议时长】2 分钟｜过渡：规则清楚了，接下来看生产环境如何通过命名空间标签优雅灰度落地。",

  "slide-10":
    "【讲解要点】重点拆解这套生产黄金组合：先 enforce=baseline 守底线，同时叠加 audit=restricted 和 warn=restricted。这样既不会一刀切打断存量业务发版，又能通过 warn 提醒开发、通过 audit 盘点不合规工作负载，等清单清零再把 enforce 切到 restricted。\n【避坑/CKA 提示】切忌配 enforce-version=latest！必须显式锁定 v1.38（如 restricted:v1.38），否则未来升级 v1.39 若新增限制，旧 Deployment 滚动重启会瞬间被拦截。\n【建议时长】2.5 分钟｜过渡：如果真有违规 Pod 撞上 PSA 红线，报错长什么样、怎么 10 秒定位修复？",

  "slide-11":
    "【讲解要点】教学员像读体检报告一样拆解 PSA 报错：不要慌，报错自带“三要素”——触发了哪个级别与版本（baseline:v1.38）、违反了哪条具体规则（privileged）、以及必须删改哪个字段。几乎不用翻文档就能按提示改对 YAML。\n【避坑/CKA 提示】CKA 排障题看到 violates PodSecurity 别忘了先 kubectl get ns --show-labels 核对命名空间上的 PSA 标签，再对照修改 Pod 的 securityContext。\n【建议时长】2 分钟｜过渡：PSA 负责把违规 Pod 拒之门外，那工作负载自身该如何配好 SecurityContext 来达标？",

  "slide-12":
    "【讲解要点】逐段解析右侧 YAML 的结构分工：Pod 级设 runAsNonRoot、runAsUser、fsGroup 和 seccompProfile 统一约束全局；容器级设只读根文件系统、drop ALL 和禁止提权。顺带点明 fsGroup 的作用——让挂载卷目录属组自动对齐非 root 进程，避免权限不足写不进去。\n【避坑/CKA 提示】高频踩坑：给官方 nginx:1.27 只加 runAsNonRoot: true 会报 CreateContainerConfigError，因镜像默认 USER 0 且需绑 80 端口，需换 nginx-unprivileged 并监听 8080。\n【建议时长】3 分钟｜过渡：把最关键的四个字段拎出来，对照看看它们各自防住哪类攻击。",

  "slide-13":
    "【讲解要点】用“攻防视角”串讲四格表：非 root 防拿宿主机特权；只读根文件系统配合 emptyDir 放临时目录（如 /tmp、/var/cache/nginx），堵死木马落盘持久化；drop ALL 砍掉 SYS_ADMIN 等核弹级能力；allowPrivilegeEscalation: false 阻断借 setuid 二进制偷偷提权。\n【互动/举例】现场问学员：只读根文件系统开了以后，应用要写日志或缓存怎么办？引导答出“日志打 stdout，临时缓存挂 emptyDir”。\n【建议时长】2 分钟｜过渡：理清了字段，再把 Pod 级与容器级、以及 SecurityContext 和 PSA 的关系彻底对齐。",

  "slide-14":
    "【讲解要点】本页解决学员最容易混淆的两个维度：横向看层级，容器级覆盖 Pod 级（但 fsGroup、sysctls 等仅在 Pod 级生效）；纵向看职责，SecurityContext 是“我自觉”，PSA 是“你必须安全”。restricted 级别校验的正是前面刚讲的这组字段，二者形成闭环。\n【实验衔接】实验 09 Lab 7 先体验默认 root 容器并手动加固，Lab 8 再套上 restricted:v1.38 标签验证强制拦截，刚好对应“先自觉、后强制”。\n【建议时长】2 分钟｜过渡：容器跑起来的权限收紧了，但如果镜像本身带毒或被篡改怎么办？来看供应链安全。",

  "slide-15":
    "【讲解要点】顺着上方 5 步闭环讲清现代供应链纵深防护：CI 阶段减体积扫 CVE，再用 Cosign 生成签名作为 OCI Artifact 存进仓库，准入阶段验签并锁定不可变的 @sha256 摘要，最后运行时靠只读根和 Falco eBPF 兜底异常行为。下方顺带讲清 imagePullSecrets 是命名空间级资源，绑到 ServiceAccount 比每个 Pod 重复写更优雅。\n【避坑/CKA 提示】私有仓库拉镜报 ImagePullBackOff，优先核对三点：Secret 是否在同一命名空间、docker-server 域名是否完全匹配、Pod 或 SA 是否引用了 imagePullSecrets。\n【建议时长】3 分钟｜过渡：PSA 只能管 Pod 安全标准，如果我们要禁止 :latest、强制私有仓库或必填 limits 怎么办？请出原生 CEL 策略。",

  "slide-16":
    "【讲解要点】讲透 ValidatingAdmissionPolicy（CEL GA）为什么是近年准入领域的里程碑：直接跑在 apiserver 进程内，毫秒级执行，彻底消灭了外部 Webhook Pod 崩溃或证书过期把整个集群锁死的“鸡生蛋”灾难。注意 Policy（规则）与 PolicyBinding（作用范围及 Deny/Warn/Audit 动作）双对象解耦设计。\n【避坑/CKA 提示】2026 实测两个易踩坑：apply Binding 后需等 1–2 秒缓存同步才会生效；此外 kubectl scale 走的是 deployments/scale 子资源，会绕过仅匹配 deployments 的规则，拦截副本数需把子资源也纳入规则。\n【建议时长】3 分钟｜过渡：现在手里有 PSA、CEL 和 Kyverno/OPA 三把工具，生产怎么分层选型不重叠？",

  "slide-17":
    "【讲解要点】带学员看懂选型矩阵和底部三层金字塔：第一层必开 PSA 锁 v1.38 守 Pod 基线；第二层所有纯校验规则（仓库白名单、禁 :latest、必填标签或 limits）优先用原生 CEL，零外部依赖；只有真正需要 Mutate 改字段、自动生成配套资源，或联网查 Cosign 镜像签名时，才引入第三层 Kyverno/OPA。\n【互动/举例】提问考一考：需求是“自动给每个新建 Namespace 生成默认 NetworkPolicy”，用 CEL 还是 Kyverno？答案是 Kyverno，因为 CEL 只校验不生成资源。\n【建议时长】2.5 分钟｜过渡：用一页完整复盘第 12 章的知识脉络。",

  "slide-18":
    "【讲解要点】按“入口闸门 → Pod 基线 → 通用策略 → 镜像与容器加固”四步串起全章：先改后校的准入流水线、PSA 三级三动作锁 v1.38、进程内 CEL 校验、SecurityContext 四大字段以及 Cosign 供应链闭环。帮助学员把零散 YAML 片段收纳进完整安全架构里。\n【实验衔接】课后趁热完成实验 09 的 Lab 7 和 Lab 8，亲手观察 violates PodSecurity 与 CreateContainerConfigError 的真实报错和修复过程。\n【建议时长】1.5 分钟｜过渡：最后用几道思考题和 CKA 考点清单检验掌握度。",

  "slide-19":
    "【讲解要点】挑 2 题现场快问快答：重点抽查“为什么生产不能写 enforce-version=latest”和“nginx:1.27 加 runAsNonRoot: true 的报错原因”，巩固最容易在实战和考场丢分的细节。其余题目留作课后自测，顺带对照底部 CKA 域 1/2/3/5 考点。\n【实验衔接】实验 09 的 Lab 9 将直接衔接到下一章——请大家预习证书检查与 etcd 静态加密，第 13 章我们把视角从容器拉升到整个集群的底座安全加固。\n【建议时长】2 分钟｜过渡：本章结束，进入第 13 章《集群安全加固》。",
};
