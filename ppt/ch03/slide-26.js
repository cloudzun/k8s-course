// slide-25.js — 本章小结
const { C, sectionTitle, numBadge } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 26, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "本章小结", C.bgLight);
    const items = [
      "方式抉择：kubeadm（过程可见、可扩展、CKA 考）＞ 托管（生产黑盒）＞ 轻量单机（本地体验）",
      "规划四件事：形态（3 节点教学 / Stacked vs External HA）、版本（1.38 三件套锁定）、三网段互不重叠、cgroup2fs 前置",
      "运行时选型：containerd 2.2（原生 CRI、CNCF 毕业）取代 dockershim；强校验 SystemdCgroup = true",
      "init 原理（v1beta4）：预检 → PKI → kubeconfig → 静态 Pod → 拉起控制面 → 附加组件 → join 命令",
      "join 原理：token（入场券）+ CA hash（防中间人）+ TLS bootstrap（换长期证书）；NotReady 等 CNI 属正常",
      "CNI 选型：Calico v3.32+（BGP + NetworkPolicy）vs Flannel（极简）vs Cilium（eBPF）；Pod 网段须与 init 一致",
      "验证四层：节点 Ready / 组件 Running / 跨节点调度 / 镜像拉取",
      "国内变通：问题本质是镜像可达性；换仓库 / 本地注入 pause / 加速站；先测再配",
      "维护起点：etcd 备份是装完集群的第一件事（CKA 必考）",
    ];
    items.forEach((g, i) => {
      const y = 1.15 + i * 0.45;
      numBadge(s, 0.7, y + 0.02, i + 1);
      s.addText(g, {
        x: 1.35, y, w: 8.05, h: 0.42,
        fontSize: 11.2, fontFace: "Microsoft YaHei",
        color: C.textDark, valign: "middle", margin: 0
      });
    });
  }
};
