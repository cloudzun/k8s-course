"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到整门课程的冲刺收官章节——第 26 章《CKS 安全专家考试指南与攻防速查》。本章基于课程 Kubernetes v1.38 基线编写，全面对齐 CNCF CKS v1.37 官方考试大纲。相比 CKA 和 CKAD，CKS 有三个最鲜明的特点：改控制面配置频率极高、错一个 YAML 参数就会锁死 API Server、工具链从操作系统内核一直跨到软件供应链。接下来我们会把 2026 年 CARE 续期新政、六大能力域 26 项考点、十张考场可以直接落地的攻防速写卡，还有控制面“零翻车”保命铁律一次给大家讲透。我们看下一页的学习目标。",

  "slide-02":
    "屏幕上的五条学习目标，就是大家接下来备考 CKS 的行动清单。第一，吃透考试核心参数、前置有效 CKA 要求、2026 年 6 月 18 日生效的 CARE 联动续期政策和 PSI 官方白名单边界。第二，看懂六大能力域权重，用 26 项官方考点映射表精准定位薄弱章节和实验。第三，把 10 大高频攻防速写卡练成肌肉记忆。第四，牢记动 kube-apiserver.yaml 之前先备份到 /tmp，以及异常时用 crictl logs 急救的三步纪律，按两小时四阶段稳妥推进。第五，跟着 4 到 6 周路线图刷透 Killer.sh 模拟考，一次通关 CKS。我们翻到下一页看考试规则。",

  "slide-03":
    "先看一张表把 CKS 的官方硬规则摸透。前置条件是必须持有有效的 CKA 认证——你可以趁打折先买考位，但必须先考过 CKA 才能预约开考时间。考试是百分百在线实操，远程监考真实多集群终端，题面支持英文、简体中文和日文实时切换。总时长 120 分钟，通常 15 到 16 道实操题，及格线 66%，证书有效期 2 年，报名附带 1 次免费补考和 2 次 Killer.sh 官方模拟考。版本基线目前对齐 Kubernetes v1.37，v1.38 发布后通常 4 到 8 周内切换，考前以 Linux Foundation FAQ 为准。重点关注底部这条 2026 年大好消息：从 2026 年 6 月 18 日起，CARE 联动续期政策正式生效，你通过或续期 CKS 会自动把已考取的 CKA 有效期顺延对齐，并级联续期 KCSA 和 KCNA！记住三个限制：不追溯 2026-06-18 之前的旧考次、不会凭空授予没考过的证书、多账号分散的话记得联系官方客服合并。",

  "slide-04":
    "CKS 继续使用 PSI Secure Browser，与 CKA/CKAD 不同，它允许查阅部分安全生态文档，但白名单边界非常严格。左边是 Linux Foundation 现行全局基础白名单的 8 个域名，包括 kubernetes.io/docs 和 blog、falco.org/docs、bom CLI 文档、etcd.io/docs、docs.cilium.io、istio.io/latest/docs，以及虽然社区已归档但仍暂留兼容的 ingress-nginx 配置文档。特别注意右边第一张卡：Trivy 和 AppArmor 并不在全局基础清单里，只有在具体题目的 Quick Reference 框里明确给出链接时才能点开！千万别手敲 trivy.dev 或 apparmor.net，否则可能触发监考警告甚至终止考试。右边第二张卡是考场操作三纪律：第一，每题开头先切 context，切错整题 0 分；第二，改节点静态 Pod 或内核配置时先从 base 机 ssh 过去再 sudo -i，完事连续 exit 退回 base 机，严禁嵌套套娃 SSH；第三，工具都已经预装好了，直接用就行。因为远程浏览器加载外站很慢，大家一定要把后面十张速写卡练熟。",

  "slide-05":
    "这一页是 CKS 六大能力域的权重全景。我们可以把 26 项考点分成左右两大阵营：左边蓝色是平台与系统防线，合计 40%，包含域 1 Cluster Setup 15%、域 2 Cluster Hardening 15% 和域 3 System Hardening 10%；右边橙色才是真正的得分主战场，合计高达 60%！其中域 4 最小化微服务漏洞 20%、域 5 供应链安全 20%、域 6 监控日志与运行时安全 20%。跟 CKA 不同，CKS 把绝大部分火力都压在了工作负载、软件制品和运行时检测上。所以记住我们的备考优先级：把第 12 到第 17 章和实验 12 到 17 彻底刷透，就已经稳稳覆盖超过 85% 的分值。接下来两页我们把全部 26 项官方考点逐一映射到教材和实验手册。",

  "slide-06":
    "这张表列出的是前三大能力域的第 1 到第 13 项官方考点。域 1 的 5 项里，NetworkPolicy 默认拒绝和 Ingress TLS 在第 10 章和实验 10，CIS 基准审查在第 14 章和实验 14，元数据端点 169.254.169.254 防护在第 10 和 14 章，二进制签名哈希校验在第 3 章和实验 03。域 2 的 4 项里，RBAC 最小权限和 ServiceAccount 治理都在第 12 章和实验 12，API Server 访问收敛在第 14 章，集群版本升级在第 18 章和实验 18。域 3 的 4 项集中在第 15 章和实验 15，涵盖宿主机 OS 减面、最小权限 IAM、外部网络暴露收敛，以及高频必考的 AppArmor 与 Seccomp 内核加固。大家对照这张表复习，哪一项心虚就立刻回到对应实验重敲一遍。",

  "slide-07":
    "接着看占分 60% 的后三大重锤域，第 14 到第 26 项考点。域 4 微服务漏洞涵盖第 13 章 PSA、第 8 和 14 章的 Secret 与 etcd 静态加密，以及第 15 章的 gVisor 沙箱容器和 Pod-to-Pod 加密。域 5 供应链安全集中在第 16 章和实验 16，覆盖基础镜像瘦身、SBOM 与 CI/CD 认知、ImagePolicyWebhook 与 Cosign 签名验签，以及 Kubesec、KubeLinter、Trivy 静态分析。域 6 运行时安全则由第 17 章和实验 17 全面覆盖，包括 Falco 行为分析、全栈威胁检测、攻击阶段溯源取证、容器运行时不可变性，以及衔接第 14 章的 Audit 日志分析。全部刷完之后，建议再去第 23 章做一次端到端综合合规验收。下面我们进入十张考场速写卡！",

  "slide-08":
    "速写卡 1 是 kube-bench 扫描与 CIS 核心组件修复。动手前永远牢记第一条铁律：先把 kube-apiserver.yaml、etcd.yaml 和 kubelet 的 config.yaml 备份到 /tmp 目录，绝对不能留在 /etc/kubernetes/manifests 里！然后按角色跑 kube-bench 定位 FAIL 项。下面的表格汇总了考场最高频的修复参数：kube-apiserver 重点看关闭匿名认证、授权模式收紧为 Node,RBAC、开启 NodeRestriction、关闭 profiling 以及配置 kubelet CA 证书；etcd 重点看客户端与 peer 双向认证设为 true、关闭 auto-tls 和 peer-auto-tls；kubelet 在 config.yaml 里关掉匿名、授权模式设为 Webhook、开启 protectKernelDefaults 并将 readOnlyPort 设为 0。切记：改完 kubelet 配置必须执行 systemctl daemon-reload 和 restart kubelet，而改完 manifests 清单后等 20 到 40 秒让静态 Pod 自动重建。",

  "slide-09":
    "速写卡 2 把网络隔离、云元数据防护和 Ingress TLS 放在一起。左边这两份 NetworkPolicy 必须练到不看文档 3 分钟内敲出来：第一份用空的 podSelector 加 Ingress 和 Egress 两个 policyTypes 实现命名空间默认拒绝；第二份在只控制 Egress 的情况下，通过 ipBlock cidr 0.0.0.0/0 配合 except 169.254.169.254/32，实现放行其他流量、唯独阻断云元数据端点，防止被攻陷的 Pod 窃取节点云凭据。右边是 Ingress 加 TLS 的标准命令流：先跑 kubectl get ingressclass 确认集群的类名——我们课程实验 10 用的是 traefik，考场如果给出的是 nginx 就照抄题面类名，然后创建 TLS Secret、用 dry-run 生成 Ingress 清单，如果题面要求仅限 HTTPS 还要补上强制跳转注解，最后用 curl --resolve 做端到端验证。",

  "slide-10":
    "这一页是速写卡 3 和卡 4。左边卡 3 讲 RBAC 最小权限收紧和 ServiceAccount 治理：先用 custom-columns 导出所有绑定，再用 auth can-i --list 冒充目标 SA 看有效权限，收紧时尽量用命名空间级的 Role 和 RoleBinding，绝不要拿 ClusterRoleBinding 偷懒替代；SA 和 Pod 上同时设置 automountServiceAccountToken: false 做双重关闭；别忘了检查 apiserver 是否启用了 NodeRestriction，多插件间用英文逗号隔开不要留空格。右边卡 4 讲平台二进制校验和宿主机减面：用 sha512sum -c 比对官方发布的哈希值；用 ss -tulnp 和 ps -ef 查出异常监听端口和进程，停用高危服务并卸载冗余包。最后配 UFW 防火墙时千万记住：一定先执行 ufw allow 22/tcp 和 6443/tcp，再去开启 default deny incoming，否则会把自己当场锁在外面！",

  "slide-11":
    "速写卡 5 和卡 6 聚焦内核加固、沙箱容器与传输加密。左边卡 5 是 AppArmor 和 Seccomp：在目标 Worker 节点用 apparmor_parser -q 加载配置并用 aa-status 确认处于 enforce 状态；特别注意从 Kubernetes v1.30 开始，appArmorProfile 已经是原生 GA 字段，v1.38 里直接写在 container 的 securityContext 下，不要再背旧版注解了！Seccomp 的 localhostProfile 路径则是相对 /var/lib/kubelet/seccomp/ 而言的，这里最容易多写前缀。右边卡 6 是 gVisor 沙箱容器和 Pod-to-Pod 加密：RuntimeClass 的 handler 要填 runsc 对齐 containerd 配置，验证跑没跑在沙箱里直接 exec 进去看 dmesg 有没有 Starting gVisor 字样。下面小表汇总了三条加密路线：本课程主线用 Istio PeerAuthentication STRICT；大纲点名了 Cilium WireGuard；底层 CNI 也支持 Calico WireGuard，考场按题面集群选型即可。",

  "slide-12":
    "速写卡 7 是 etcd 静态加密和 PSA restricted。先用 head -c 32 /dev/urandom | base64 生成随机密钥，然后写 /etc/kubernetes/enc/enc.yaml。这里最核心的机制就是 providers 顺序：API Server 写入永远用第一位，读取按顺序往下尝试。所以 aescbc 必须放第一，identity: {} 必须放最后用来兜底读取历史明文 Secret——放第一位加密失效，删掉的话老明文 Secret 会瞬间解密失败崩溃！改完 kube-apiserver 参数并只读挂载目录后，存量 Secret 不会自动变密文，必须执行 kubectl get secrets -A -o json | kubectl replace -f - 全量重写，再用 etcdctl get 验证开头前缀是不是 k8s:enc:aescbc:v1:key1。右边是给命名空间打 PSA restricted v1.38 标签，记住：打上 enforce=restricted 不会杀掉正在运行的违规 Pod，但会立刻拦截后续任何违规的创建或重建！",

  "slide-13":
    "速写卡 8 和卡 9 覆盖占分 20% 的供应链主战场。左边卡 8 把常用 CLI 一次列全：Trivy 扫镜像高危漏洞加 --exit-code 1，扫清单用 trivy config，生成 SBOM 可以用 trivy、syft 或官方 bom 工具；静态合规评分用 kubesec 和 kube-linter；镜像签名验签用 cosign verify。写 Dockerfile 记住多阶段构建、用 scratch 或 distroless、显式非 root 用户、禁用 latest 并且绝不往镜像层塞密钥。右边卡 9 是 CKS 最容易把控制面改挂的 ImagePolicyWebhook：核心文件是 admission_config.yaml，记住考场经常要求后端不可达时拒绝创建 Pod，所以一定要显式设置 defaultAllow: false！接着在 kube-apiserver.yaml 里改三处：启用插件里追加 ImagePolicyWebhook 且保留 NodeRestriction、加上 --admission-control-config-file 参数、只读挂载 epconfig 目录。改完务必提交一个违规镜像做负向拒绝验证。",

  "slide-14":
    "最后一张速写卡 10 衔接第 17 章运行时检测、取证和审计溯源。左边先把 Falco 的 falco_rules.local.yaml 校验重启流程练熟，再牢记节点级取证五板斧：crictl ps 和 inspect 拿宿主机 PID，查 /proc/<PID> 下面的 exe、cmdline 和 environ，用 lsof 看打开文件和外连，必要时短时 strace 采样系统调用，确认属主后再做止损。右边是 Audit Policy 骨架，记住规则从上到下“首条匹配即止”，顶部加 omitStages 跳过 RequestReceived，静音高频 events 噪音，最关键的是 secrets 资源最高只能记 Metadata，严禁开 RequestResponse 泄露明文！挂载到 apiserver 时别忘了配上 maxage、maxbackup、maxsize 轮转参数，再用 jq 按 verb、resource、user.username 等字段精准溯源。到这里十张攻防速写卡全部过完了！",

  "slide-15":
    "这一页是我在考前最想叮嘱大家的保命铁律。先看顶部两小时四阶段推进节奏：前 2 分钟配好 vim、alias 和通览全部题目；第 2 到 65 分钟把高把握、不碰控制面的应用和命名空间题先稳稳落袋，比如 NetPol、RBAC、SA、PSA、Trivy、二进制校验和不可变性；第 65 到 105 分钟再集中精力攻坚要改 apiserver 的重型题；最后 15 分钟复查所有集群 Ready 和指定输出文件。左下角是 apiserver 改坏后的 90 秒急救三步法：动手前永远备份到 /tmp，改完 watch crictl ps 等 20 到 40 秒；如果 6443 refused 了，立刻 crictl ps -a 找到最新退出的容器 ID，用 crictl logs --tail=40 直读精确报错行；两分钟内修不好马上从 /tmp 回滚。记住右边五条防锁死清单：绝不删 RBAC 或 Node 鉴权、谨慎给 kube-system 打 restricted PSA、操作前先看 hostname 和 current-context、改完必做正向加负向双验证。记住那个真实惨案：千万别把 .bak 留在 /etc/kubernetes/manifests 里，kubelet 会全目录扫描把它当双胞胎静态 Pod 拉起死循环！",

  "slide-16":
    "最后给大家送上一份 4 到 6 周备考冲刺路线图。第 1 到 2 周主攻平台与系统加固，把第 3、10、12、13、14、15 章和对应实验啃透，拿下 NetPol、IMDS、kube-bench、etcd 加密、AppArmor/Seccomp、gVisor 和 mTLS。第 3 到 4 周攻坚供应链和运行时，打穿第 1、16、17 章，练熟 Trivy、SBOM、Cosign、ImagePolicyWebhook、Falco 和 Audit jq 溯源。第 5 到 6 周集中刷透两次 Killer.sh 全真模拟考，并且一定要亲手故意改错一次 kube-apiserver.yaml，练习 90 秒内用 crictl logs 救回的肌肉记忆！做到不翻笔记手写 IMDS 和 EncryptionConfiguration、Killer.sh 稳定 65% 以上，就放心大胆进考场。拿下 CKA、CKAD 和 CKS 三证，你已经完整具备了集群运维、云原生交付与纵深安全攻防三大核心能力。祝大家冷静作答、一次通关！",
};
