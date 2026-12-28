"use strict";

module.exports = {
  "slide-01":
    "【讲解要点】破题强调视角跃迁：第 12 章守的是“工作负载与准入”，第 13 章守的是“集群底座自身”。哪怕所有 Pod 都按 restricted 跑，只要 CA 私钥泄露、etcd 落盘明文或 kubelet 10250 门户大开，攻击者照样一键接管全集群。本章贯穿三大 CA、KMS v2 信封加密、kubelet 加固、审计与 CIS 基线。\n【互动/举例】可以抛个真实运维痛点：不少团队集群稳定跑满 365 天，第 366 天凌晨突然 kubectl 全挂——为什么？答案就在本章证书体系里。\n【建议时长】1.5 分钟｜过渡：先明确本章 6 项核心学习目标。",

  "slide-02":
    "【讲解要点】帮学员把 6 条目标归为三条清晰主线：证书线（信任链与续期）、数据线（etcd 静态加密与 KMS v2）、节点与合规线（kubelet Webhook、审计日志与纵深防御）。学完后能直接画出一张集群级安全加固蓝图。\n【实验衔接】本章实操全落在实验 09 Lab 9，包含证书到期检查续期、etcd aescbc 静态加密验证与 kubelet 安全配置核查。\n【建议时长】1 分钟｜过渡：首先从第一条主线切入——集群信任链总览。",

  "slide-03":
    "【讲解要点】用页尾那句口诀定调：“证书保通信、加密保落盘、kubelet 保入口”。回扣第 3 章 kubeadm init 时自动生成的那堆 PKI 文件，今天终于把它们背后的信任关系彻底拆解清楚。\n【互动/举例】引导学员回忆：第 2 章讲过控制面组件之间全走 HTTPS，那它们彼此凭什么相信对方不是中间人？靠的就是共同信任的 CA 根证书。\n【建议时长】1 分钟｜过渡：来看全局最核心的一张架构图——三大独立 CA 信任链。",

  "slide-04":
    "【讲解要点】带学员分三栏读懂为什么 kubeadm 刻意拆出三套独立 CA 而不是一把梭：集群主 CA 管控制面与 kubectl；etcd 专属 CA 隔离存储层，防止普通集群签发权限越界直连 etcd；聚合代理 CA 专供 metrics-server 等扩展 API 代理认证；此外 sa.key 是签发 ServiceAccount Token 的非对称密钥对，并非 X.509 证书。\n【避坑/CKA 提示】记住有效期差异：三大 CA 根证书默认 10 年，叶子证书默认 1 年；ca.key、etcd/ca.key、sa.key 权限必须 600，绝不可提交到 Git 仓库。\n【建议时长】3 分钟｜过渡：把 /etc/kubernetes/pki/ 目录下的具体文件摊开，逐一认清各自用途。",

  "slide-05":
    "【讲解要点】按调用方向帮学员记忆这份证书清单：服务端亮 server 证（apiserver.crt、etcd/server.crt），客户端亮 client 证（apiserver-kubelet-client、apiserver-etcd-client）。重点提醒 apiserver 同时扮演服务端和客户端双重角色，因此持有多张不同用途的证书。\n【避坑/CKA 提示】排查 mTLS 握手失败时，先用 openssl x509 -in <crt> -noout -text 看 Subject、SAN 和 Issuer，确认到底连错了谁的 CA。\n【建议时长】2 分钟｜过渡：明白了谁持哪张证，也就容易理解为什么证书过期会让整个集群瞬间瘫痪。",

  "slide-06":
    "【讲解要点】结合三步流程图讲清连锁反应：因为全链路强制双向 TLS，只要 apiserver 服务端证书过期，kubectl、controller-manager、scheduler 和所有 kubelet 同时校验报 x509: certificate has expired，虽然容器还在跑，但集群彻底失去管控能力；若是单个 Worker 的 kubelet 证书过期，该节点会掉成 NotReady。\n【互动/举例】提醒学员一个常被误解的事实：证书过期时存量业务流量短时间可能还在通，但无法扩容、自愈或发版，越早发现越安全。\n【建议时长】2 分钟｜过渡：既然过期后果严重，例行检查和续期命令怎么规范操作？",

  "slide-07":
    "【讲解要点】示范两条核心命令：check-expiration 看剩余天数，renew all 把全部控制面叶子证书一键顺延 1 年。重点讲透续期后的“两步收尾”——静态 Pod 需确认 kubelet 已加载新证书（必要时重启控制面组件），且本地 ~/.kube/config 不会自动刷新，必须把更新后的 admin.conf 同步覆盖过去。\n【实验衔接】实验 09 Lab 9 会亲手跑这两条命令，并验证 Worker 节点 kubelet 的 rotateCertificates 自动轮换机制，无需逐台手动续期。\n【建议时长】2.5 分钟｜过渡：除了组件间通信，证书还贯穿用户身份与传输层加密强度，下页补充这两块。",

  "slide-08":
    "【讲解要点】前半段把第 11 章与本章串联：普通用户的 kubeconfig 里嵌的 client-certificate-data，和组件证书用的是同一套 X.509 校验机制，CA 验签通过后读取 CN 作为用户名、O 作为用户组。后半段说明合规加固：等保或金融审计常要求显式锁死 --tls-min-version=VersionTLS12 与白名单密码套件，修改方式同样是编辑 apiserver 静态清单。\n【避坑/CKA 提示】改 /etc/kubernetes/manifests/kube-apiserver.yaml 前务必先备份到其他目录（不要留在 manifests 目录内，否则 kubelet 会当成第二个静态 Pod 一起拉起）。\n【建议时长】2 分钟｜过渡：证书线收尾，下面切入第二条主线——etcd 数据安全。",

  "slide-09":
    "【讲解要点】用三层剥洋葱的方式引出 etcd 安全：网络层 2379/2380 早已全链路 mTLS，但很多人误以为这样就安全了——其实 etcd 数据落盘默认完全明文，而日常备份出来的快照文件同样带着明文 Secret，这就是数据线要补齐的核心短板。\n【互动/举例】问学员：如果有人偷走了机房的旧硬盘或对象存储里的 etcd.db 快照，没有集群权限能看到数据库密码吗？未开静态加密时，strings 命令就能直接看出来。\n【建议时长】1 分钟｜过渡：先看通信层与备份层的具体加固基线。",

  "slide-10":
    "【讲解要点】明确 2379（客户端通信）与 2380（etcd 节点间 Raft 同步）各自对应的双向证书，把传输层和落盘层的安全边界彻底切开。特别强调一句老生常谈却高频踩坑的铁律：Secret 的 base64 只是编码不是加密，不配 EncryptionConfiguration 或 KMS v2，etcd 数据目录与快照就都是裸奔。\n【避坑/CKA 提示】CIS 核查硬性要求：/var/lib/etcd 数据目录权限必须为 700 且属主为 etcd，防止宿主机普通账号直接读取底层 BoltDB 文件。\n【建议时长】2 分钟｜过渡：如何让 apiserver 实现“写入即加密、读出即解密”？看静态加密配置机制。",

  "slide-11":
    "【讲解要点】重点讲透 EncryptionConfiguration 里 providers 数组的顺序语义：排在第一位的 provider 负责新写入加密；读取时则按顺序依次尝试解密。所以 identity: {} 必须放在末尾兜底存量未加密数据——既不能删（删了老 Secret 全读不出来），也不能放第一（放第一等于关闭加密）。\n【实验衔接】实验 09 Lab 9 会带大家编写 enc.yaml、挂载进 apiserver 静态清单并触发自动重建；记住启用后只对新写入生效，旧 Secret 需 kubectl get secrets -A -o json | kubectl replace -f - 刷写一遍。\n【建议时长】3 分钟｜过渡：配置生效后，怎么证明落盘的确实是密文而不是心理安慰？",

  "slide-12":
    "【讲解要点】通过对比演示建立直观认知：用 kubectl get secret 拿到的依然是明文（应用无感知），但直接用 etcdctl 读底层 /registry/secrets/... 键值时，开头变成了 k8s:enc:aescbc:v1:key1: 乱码前缀，这才算真正验收通过。同时点出本地文件存密钥的痛点——密钥和配置都在控制面磁盘上，轮换繁琐。\n【实验衔接】实验 09 Lab 9 实测注意：kubeadm 宿主机默认不装 etcdctl，由于 etcd 静态 Pod 跑在 hostNetwork，直接 kubectl -n kube-system exec etcd-node1 -- etcdctl 连 127.0.0.1:2379 最稳妥。\n【建议时长】2.5 分钟｜过渡：既然本地 aescbc 密钥难托管、难轮换，生产企业怎么破局？看 KMS v2 信封加密。",

  "slide-13":
    "【讲解要点】带学员走一遍四步信封加密图，讲清 DEK 与 KEK 的精妙分工：apiserver 本地生成随机 DEK 加密海量 Secret 数据体，只把极短的 DEK 发给 KMS 插件，由永不离开云端 HSM 的 KEK 加密成密文 DEK，连同 key_id 一起落盘 etcd。读路径命中内存 DEK 缓存直接解密，兼顾高安全与低延迟。\n【避坑/CKA 提示】KMS v1 已在近期版本弃用移除，新架构统一配 apiVersion: v2；同时务必留意末尾仍保留 identity: {} 兜底迁移期的存量明文。\n【建议时长】3 分钟｜过渡：数据线讲完，切入第三条安全线——Worker 节点上的 kubelet 入口加固。",

  "slide-14":
    "【讲解要点】很多运维只盯着 6443 端口，却忘了每个 Worker 节点上还有个直管容器生死的 10250 端口。一旦 kubelet 放开匿名访问或误配 AlwaysAllow，攻击者扫通内网 10250 就能绕过 apiserver 直接在任何容器里执行命令，相当于整台节点沦陷。\n【互动/举例】可以举例：早年多起挖矿木马横向扩散事件，根因正是云主机安全组暴露了 10250 或历史遗留的 10255 只读口。\n【建议时长】1 分钟｜过渡：打开 /var/lib/kubelet/config.yaml，逐行核对生产安全基线。",

  "slide-15":
    "【讲解要点】讲透 kubelet 的“委托设计哲学”：kubelet 自己不维护用户库也不存 RBAC 规则，收到 10250 请求后，通过 Webhook 把 Token 扔给 apiserver 做 TokenReview 认证，再做 SubjectAccessReview 授权——全集群统一身份与权限体系。顺带解释 readOnlyPort: 0 关死 10255，protectKernelDefaults: true 守住内核参数基线。\n【实验衔接】实验 09 Lab 9 会登录节点核查 /var/lib/kubelet/config.yaml 的这几项配置，确认匿名访问关闭且授权模式为 Webhook。\n【建议时长】2.5 分钟｜过渡：防线筑好了，如果真发生越权或误删，怎么做到“出事查得到”？看 API Server 审计日志。",

  "slide-16":
    "【讲解要点】按图拆解审计四阶段与四个记录级别，重点讲两条真金白银的生产调优经验：第一，omitStages 跳过 RequestReceived 能直接砍掉近一半冗余日志；第二，secrets 最高只配 Metadata——记清“谁在何时读/删了哪个 Secret”，绝不记 Request/RequestResponse，否则明文密码直接写进日志平台酿成二次泄露。\n【避坑/CKA 提示】审计日志默认关闭，开启时务必配齐 --audit-log-maxage、maxbackup、maxsize 轮转参数，防止审计文件把控制面根盘打爆导致集群不可用。\n【建议时长】3 分钟｜过渡：把第 9 到 13 章全部安全能力拼在一张图里，建立纵深防御全局观。",

  "slide-17":
    "【讲解要点】这一页是整个安全篇（第 9–13 章）的收束升华。用上方“Secret 三道保护”与下方“四层纵深防御”讲清安全架构的核心思想：不迷信任何单点防御，而是层层设卡——网络到不了、权限拿不到、容器逃不出、落盘解不开、出事查得到。\n【互动/举例】让学员对照四层快速自检：如果只配了 etcd 加密却没配 RBAC，能防住合法账号 kubectl get secret 吗？显然不能，每层各司其职缺一不可。\n【建议时长】2 分钟｜过渡：这么多加固项靠人肉逐项检查容易漏，生产怎么自动化巡检？看 CIS Benchmark。",

  "slide-18":
    "【讲解要点】带学员按表速览 CIS Kubernetes Benchmark 的六大检查域，把前面分散的知识点落成可验收的红线指标：控制面关键文件权限 600、etcd 目录 700 且双向认证、CM/Scheduler 仅监听 127.0.0.1 并关闭 profiling、Worker 锁死 10250/10255。介绍开源工具 kube-bench 一键扫描输出 PASS/WARN/FAIL 报告。\n【避坑/CKA 提示】不要盲目追求 kube-bench 100% PASS，部分托管集群或特定网络插件会有合理例外，生产做法是建立基线白名单并在 CI/季度巡检中防回归。\n【建议时长】2.5 分钟｜过渡：进入本章小结，把集群安全加固六大支柱再梳理一遍。",

  "slide-19":
    "【讲解要点】顺着六条主干收口：三大独立 CA 与证书续期、aescbc 到 KMS v2 信封加密、kubelet Webhook 入口加固、审计四阶段与 secrets 仅记 Metadata、以及 kube-bench 自动化核查与四层纵深防御。点明安全加固和下一章集群维护的天然衔接——证书续期、静态清单改动与快照加密都要纳入标准维护流程。\n【实验衔接】课后务必完成实验 09 Lab 9，亲手敲一遍证书续期、静态加密前缀验证与 kubelet 配置检查，把纸面配置变成肌肉记忆。\n【建议时长】1.5 分钟｜过渡：用 6 道思考题做当堂复盘。",

  "slide-20":
    "【讲解要点】重点抽查两道高价值实战题：漏写 identity: {} 会引发什么灾难（存量未加密 Secret 全部解密失败导致组件异常），以及为何 secrets 审计只能记 Metadata。同时提醒学员对照底部 CKA 考点，特别是排障 x509 certificate expired 的标准排错链路。\n【实验衔接】完成实验 09 全部任务后，就可以开启第 14 章与实验 12 的学习——真正上手节点的排空维护、kubeadm 版本升级与 etcd 灾难恢复。\n【建议时长】2 分钟｜过渡：本章完结，下一章进入第 14 章《集群维护与运维》。",
};
