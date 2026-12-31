"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到第 16 章《容器与软件供应链安全》。前面两章我们把 Kubernetes 控制面底座、操作系统、内核防线和东西向加密一层层锁得像铁桶一样，但大家想一个残酷的问题：再坚固的堡垒，能挡住被人“主动搬进门”的木马镜像吗？\n\nSolarWinds 构建链路投毒、Codecov 脚本被篡改、XZ Utils 上游后门，这些震撼业界的安全事件都在提醒我们：攻击者早就懒得费力硬敲正门了，而是直接污染软件制品的上游。只要一个藏着后门或高危 CVE 的镜像走了合法的 CI/CD 流水线推进生产仓库，集群里所有传统防线都会认为它“身份合法、配置合规”而畅通放行。这一章对应 CKS 域 5“供应链安全”，权重高达 20%，同时也覆盖 CKAD 域 1。我们会从 SLSA 全景一路贯通到镜像瘦身、SBOM、静态分析三件套、ImagePolicyWebhook 和 Cosign 签名验签。我们翻到下一页看学习目标。",

  "slide-02":
    "屏幕上的六条学习目标，正好对应供应链从左到右的完整防线。第一条是用 SLSA 框架看清代码提交、CI 构建、仓库存储到集群运行全链路上的威胁点；第二条是练就火眼金睛，识别 Dockerfile 里的六大反模式，掌握多阶段构建、Distroless、非 root 数字 UID 和不可变摘要锁定。\n\n第三条是对比 SPDX 和 CycloneDX 两大 SBOM 国际标准，理解怎么把物料清单存下来做离线 CVE 溯源和 VEX 降噪；第四条是协同使用 Trivy、Kubesec 和 KubeLinter 这套静态分析三件套；第五条是啃下 CKS 经典必考的 ImagePolicyWebhook 三文件联动与 defaultAllow: false，并理性对比现代 CEL ValidatingAdmissionPolicy 和 Kyverno verifyImages；第六条是搞懂 Sigstore 和 Cosign 的密钥对与无密钥 OIDC 签名原理，学会排查 Webhook 锁死集群和 Trivy 告警风暴。我们马上进入第一部分。",

  "slide-03":
    "第一部分我们聚焦供应链威胁全景与镜像攻击面瘦身。先抓住供应链安全最核心的本质变化：过去我们只管“是谁部署了这个容器、它跑起来的权限大不大”，现在我们必须把视角往左移，追问更底层的三件事——“这份镜像到底是谁用什么代码构建出来的、里面除了业务程序还悄悄塞进了哪些工具和依赖、从仓库推到生产节点的路上有没有被人掉包篡改过”。接下来我们用 OpenSSF 提出的 SLSA 框架，把构建、扫描、签名、准入这整条闭环彻底铺开，再回到大家每天都在写的 Dockerfile 与镜像标签，把第一道防线扎稳。",

  "slide-04":
    "为了把供应链安全变成可度量的工程标准，OpenSSF 和 Google 提出了 SLSA 框架。看上半区四张卡片：Build L0 就是没有保障的手工打包，出了事根本不知道谁编的；Build L1 把构建脚本化、自动化，并生成来源证明 Provenance，记录哪个仓库、哪个 commit 和什么命令编出来的；Build L2 迈了一大步，把构建搬上受托管的 CI 平台，由平台给来源证明做数字签名，防止事后伪造；Build L3 要求每次构建都在临时隔离环境里跑，签名密钥和用户代码严格隔离，哪怕构建脚本本身夹带私货也偷不走密钥。\n\n再看下半区的六段闭环流程图：构建与瘦身产出最小化的 OCI 镜像和不可变 @sha256 摘要，接着扫描与物料阶段生成 SBOM 并跑 Trivy、Kubesec、KubeLinter 审查，过审后由 Cosign 对着这个摘要签名，把镜像、签名、SBOM 一起存进私有 OCI 仓库，最后进集群前还要过准入闸门验签放行，运行期再衔接第 17 章的 Falco 监控。大家记住核心认知：每一段都以前一段产出的 @sha256 摘要为锚点，只要中间绑在可变标签上，供应链就会在最后一公里瞬间失效。",

  "slide-05":
    "我们先解决第一个问题：镜像里装得够不够少？在 CKS 视角下，给基础镜像瘦身绝不仅仅是为了省磁盘和拉取快，更核心的目的是剥离攻击者的“就地取材”工具、砍掉 CVE 爆炸半径。大家看表格对比：一台完整的 ubuntu:24.04 有 75 到 120 MB，里面塞着 bash、apt、curl、tar、perl 等上百个包，只要业务出现一个 RCE，攻击者拉起 /bin/sh 再敲个 curl 就能下木马扫内网，所以它只适合放构建阶段。精简版 slim 仍有 sh 和 apt，适合强依赖 glibc 的传统应用过渡；alpine 只有 5 到 8 MB 但带 ash 和 apk，而且要注意 musl libc 和 glibc 在 DNS 解析上的兼容性差异。\n\n生产默认首选是 Distroless，体积 2 到 25 MB，里面压根没有 Shell 和包管理器，CVE 暴露面极低；纯静态编译的 Go 或 Rust 甚至可以直接用 0 字节基底的 Scratch，自己按需拷入 CA 根证书和时区文件就行。很多同学会问：“没了 Shell，线上出故障怎么排障？”答案在右下角中间卡片：用 Kubernetes 原生的 kubectl debug 临时调试容器，不污染生产镜像照样进进程命名空间排查。而且不管你用本课程主线的 nerdctl 加 buildkitd 还是 docker build，这些多阶段瘦身原则完全通用。",

  "slide-06":
    "选中了好基底，还得把 Dockerfile 里的安全反模式彻底清零。左侧表格总结了 CKS 考场和企业评审里最常抓出的六宗罪：第一，不写 USER 或写 USER root，必须改成非 root 数字 UID，比如 65532:65532，既满足最小权限也不会踩 kubelet runAsNonRoot 报错；第二，用 ADD 拉远端 URL 压缩包，隐式解压又没完整性校验，应改为 COPY 拷本地，远端下载放到 builder 阶段显式 curl 加 sha256sum 校验；第三，把密钥写进 ENV 或 ARG 再用 RUN rm 删除——大家千万盯紧底部警示！OCI 镜像是 UnionFS 分层叠加，rm 只是在新层打了个 whiteout 删除标记，旧层里的 .env 明文完好无损地躺在仓库 Blob 里，正确做法是使用 BuildKit 的 --mount=type=secret 挂临时凭据，不让秘密进层，一旦泄露必须立刻吊销轮换！\n\n第四，终态镜像留着 curl、wget、sh，必须靠右侧这样的多阶段构建，只把编译好的二进制拷进 distroless/static-debian12:nonroot；第五，别用 FROM nginx:latest，基础镜像锁定摘要、软件包固定版本；第六，一定要写好 .dockerignore，排除 .git、.env、id_rsa 和 kubeconfig，别一把 COPY . . 全打包进去。",

  "slide-07":
    "再来说一个既考 CKS 也考 CKAD 的细节：为什么不能在生产里用 :latest？大家记住一句话——镜像标签只是仓库里的一个可变指针，今天 app:1.4.2 指向构建 A，明天就可能被 CI 失误或黑客悄悄覆盖成构建 B。而摘要 @sha256 是对 OCI Manifest 所有层计算出的内容寻址指纹，就算内容只变了 1 个比特，containerd 校验失败就会直接拒绝拉取。\n\n看下面这张 imagePullPolicy 行为表：写 app:latest 或干脆不写标签，默认策略是 Always，每次启动都强依赖仓库在线，一旦仓库标签被劫持瞬间扩散全集群；写 app:1.4.2 语义标签，默认是 IfNotPresent，node1 和 node2 缓存的时间不同就可能跑着同名但内容完全不同的“幽灵版本”；而最推荐的写法是“可读标签加 @sha256 摘要”，既保留了人类能看懂的版本号，默认 IfNotPresent 也能兼顾本地缓存速度，同时在底层彻底锁死镜像内容不可变。",

  "slide-08":
    "镜像做精简、摘要锁死了，我们进入第二部分——SBOM 物料清单与静态安全分析。这部分重点解决供应链里的第二个关键追问：“我手上这个镜像里面到底装了什么开源组件，它们安不安全？”我们不仅要学会在 SPDX 和 CycloneDX 两大开放标准之间做选型、把“静态成分清单”和“动态漏洞扫描”彻底解耦，还要把 Trivy、Kubesec 和 KubeLinter 这三把利器串成一套左移检查组合拳，赶在代码合入和镜像上线之前就把高危缺陷挡在门外。",

  "slide-09":
    "当 Log4j 或者 XZ Utils 这种核弹级零日漏洞突然爆发时，安全团队最崩溃的往往不是怎么修，而是“全公司几百个微服务、上千个镜像里，到底哪些中招了？”如果每次都要临时拉镜像、拆层、正则搜文件，动辄好几天。SBOM 软件物料清单就像食品包装袋上的配料表，把 OS 包、语言依赖库、版本号、许可证全列成机器可读的 JSON。\n\n上方对比表列出两大国际标准：SPDX 由 Linux Foundation 主导，是 ISO 5962 国际标准，起源偏向开源许可证合规与法务审计，Kubernetes 官方发版用的就是 SPDX；CycloneDX 由 OWASP 主导，天生面向应用安全，原生内嵌 VEX、依赖图谱、加密物料 CBOM 和机器学习物料清单 ML-BOM。很多团队在 CI 里顺手两份都归档。\n\n再看下面的流程图，记住一个关键设计思想：SBOM 和漏洞扫描必须解耦！今天扫出来零高危不代表明天不爆零日漏洞。把静态 SBOM 存在仓库里，新 CVE 一公布，直接拿新漏洞库去碰撞已存的 SBOM，也就是敲一句 trivy sbom，不用重新拉取成百上千个历史镜像就能秒级锁定爆炸半径！至于大量“底层库有漏洞但业务压根没调用”的噪音，就靠 VEX 文档的四个状态来治理：affected 受影响、not_affected 不受影响、fixed 已修复、under_investigation 排查中。",

  "slide-10":
    "左移阶段有两个极容易被初学者混为一谈的概念：漏洞扫描查的是二进制和依赖包里有没有已知 CVE；静态配置审计查的是你写的 Dockerfile 和 YAML 声明本身危不危险。大家牢记，就算一个零 CVE 的纯净镜像，只要 YAML 里开了 privileged: true，照样能瞬间打穿宿主机！\n\n所以表格里我们推荐组合出“静态分析三件套”：第一把瑞士军刀是 Trivy，镜像 CVE、硬编码密钥、SBOM 生成和 Dockerfile/YAML 的 config 审计一把全包，如果只能装一个工具就选它。第二把是 Kubesec，专精 Kubernetes 清单定量风险打分，看左下角输出示例，privileged: true 直接扣 30 分置负失败，而 readOnlyRootFilesystem 加 1 分，特别适合 CI 卡“得分大于 0”的硬门槛。第三把是 KubeLinter，由 StackRox 开源，专注团队规范与可靠性最佳实践，比如探针、资源限额、非 root，通过右下角的 .kube-linter.yaml 灵活启停规则，误报可控性非常高。",

  "slide-11":
    "静态扫描管住了 CI 流水线里的“应该”，但如果有人跳过 CI 直接敲 kubectl run 拉了个挖矿镜像呢？所以第三部分我们回到 kube-apiserver 的准入控制层，把“仅允许受信任仓库、禁止可变标签、验证数字签名”写成硬性门禁，同时打通 Sigstore 和 Cosign 签名闭环。",

  "slide-12":
    "ImagePolicyWebhook 是 CKS 考场里非常经典的硬核考点。看上方调用链：开发者或 CI 提交 Pod 后，kube-apiserver 会把镜像列表打包成 ImageReview JSON，通过双向 mTLS 发给外部策略 Webhook，对方返回 status.allowed 是 true 才写入 etcd，false 就直接 403 拒绝。\n\n要在 kubeadm 集群里把它配通，缺一不可要搞定三个联动文件：第一份是左下角的 admission_config.yaml，声明 ImagePolicyWebhook 插件指向哪个 kubeconfig，配置缓存时间 allowTTL、denyTTL、重试退避 retryBackoff，以及最关键的开关 defaultAllow: false——它叫 Fail-Closed 故障闭锁，意思是后端一旦失联，宁可拒绝创建所有新 Pod 也绝不盲目放行未知镜像！第二份是 webhook-kubeconfig.yaml，用标准 kubeconfig 格式写清后端 HTTPS 地址、CA 证书和 apiserver 访问后端出示的客户端证书密钥。第三份就是 kube-apiserver.yaml 静态 Pod 清单的三处改动：在 --enable-admission-plugins 里追加 ImagePolicyWebhook（千万保留原插件！），加上 --admission-control-config-file 指向第一份文件，再把整个 admission 目录以 readOnly: true 挂载进容器。再次提醒，动手改静态清单前一定先备份到 /tmp。",

  "slide-13":
    "学完了经典考点，我们必须站在 Kubernetes v1.38 的真实生产视角做一次理性选型。如果你今天新建一座集群，只想实现“允许仓库白名单 + 禁用 :latest”，其实已经不再建议去维护一套单点风险极高的外部 ImagePolicyWebhook 了。\n\n看这张三方对照表：原生 GA 的 CEL ValidatingAdmissionPolicy 直接跑在 kube-apiserver 进程内部，零外部依赖、零证书运维、零死锁风险，写好左下角那几行 startsWith 加不以 :latest 结尾的表达式就立刻生效，还可以灵活按命名空间灰度。唯一限制是 CEL 没法发起外部网络请求或做密码学验签——而这正好是右侧 Kyverno verifyImages 的强项！它作为独立控制器运行，开箱即用验证 Cosign 签名，还能设 mutateDigest: true 自动把标签改写锁定成 @sha256 摘要。记住底部的一句话决策：备考 CKS 必须亲手配通 ImagePolicyWebhook；生产上纯白名单和禁 latest 交给进程内 CEL，密码学验签交给 Kyverno。",

  "slide-14":
    "白名单只能保证镜像来自私有仓库，挡不住仓库账号被盗后推上来的伪造镜像。所以最后一环是 Sigstore 社区的事实标准 Cosign，它最大的工程巧思是直接把签名作为 OCI Artifact 存在镜像旁边，不用另建签名数据库。\n\n上方两张卡片对比两种签名模式：模式一是密钥对签名，用 cosign generate-key-pair 生成公私钥或接云端 KMS，CI 拿私钥签镜像摘要，验签方拿 cosign.pub 校验，特别适合离线内网和我们的实验环境。模式二是更先进的无密钥 OIDC 签名，彻底消灭了“长期静态私钥怎么管、怎么轮换”的老大难。大家顺着下面的流程图走一遍：CI 构建任务拿 OIDC Identity Token 去找 Fulcio 短期 CA 换一张只有约 10 分钟有效的临时证书，用内存里的临时密钥给镜像摘要签名并存入 OCI 仓库，同时把签名事件和时间戳写进只追加、密码学防篡改的 Rekor 透明审计日志。这样哪怕几个月后那张 10 分钟的证书早就过期了，验签方只要查 Rekor 确认“签名发生在这张证书有效期内且身份匹配预期仓库”，签名依旧长期可信！别忘了底部铁律：务必签在 @sha256 摘要上，绝不签在可变 tag 上。",

  "slide-15":
    "收尾前我们来看两个真实的生产排障微案例，顺带把本章和实验 16 串起来。左边微案例一：某团队上了 ImagePolicyWebhook 且开了 defaultAllow: false，结果后端校验服务单点部署、证书过期崩溃，瞬间导致全集群扩容 Pod 甚至重启的 CoreDNS 都创建失败，报错 failed calling webhook 和 x509 expired。排查时进控制面查 crictl logs 定位闭锁态，用 openssl x509 核对证书到期。防复发除至少双副本加 cert-manager 自动轮换外，根本出路还是把纯白名单迁回进程内的 CEL 策略。\n\n右边微案例二：安全团队在 CI 一刀切加了 trivy image --severity HIGH,CRITICAL --exit-code 1，上线首日超过 70% 服务构建全红，连官方基础镜像也一堆告警。抽检发现很多是上游尚无补丁的 will_not_fix 或者业务没调用的库。治理办法是先把硬阻断收敛为 CRITICAL 加 --ignore-unfixed，HIGH 和未修复项按 SLA 进大盘跟踪，同时切 Distroless 定期周度重建，所有 .trivyignore 和 VEX 豁免都必须写明负责人和过期时间 TTL。\n\n下方表格汇总了实验 16 的五个 Lab：Lab 1 到 Lab 4 是必做，覆盖 Trivy 扫描、SBOM 生成与离线复查、Kubesec/KubeLinter 修复、ImagePolicyWebhook 三文件联动与 CEL 对照；Lab 5 是推荐，带大家用 Cosign 对本地私有仓库镜像签名验签并按 @sha256 部署。下一章第 17 章，我们用 Falco（modern_ebpf）守住运行时威胁检测与应急取证的最后一块拼图。",

  "slide-16":
    "最后我们用六道思考题快速验收一遍核心概念。第一题记住 UnionFS 的 whiteout 机制删不掉旧层秘密，构建期凭据只能靠 .dockerignore 加 BuildKit secret 挂载。第二题 Distroless 既极小攻击面又断绝就地取材工具还默认非 root，无 Shell 排障交给 kubectl debug。第三题 SPDX 偏许可证合规和 K8s 官方发版，CycloneDX 偏应用安全与 VEX，存静态 SBOM 是为了新 CVE 爆发时不用重拉镜像就能秒级复查。\n\n第四题三件套分工明确，只扫 CVE 拦不住 privileged: true 这类高危声明。第五题 defaultAllow: false 下后端挂了会让全集群所有新建更新 Pod 瘫痪，v1.38 新集群纯白名单优先选零依赖的 CEL。第六题签 @sha256 防止标签漂移，无密钥模式靠 Rekor 透明日志锁住签名发生时间戳，所以短期证书过期后验签依然有效。把底部这四项 CKS 域 5 考点全部拿下，我们第 17 章见。",
};
