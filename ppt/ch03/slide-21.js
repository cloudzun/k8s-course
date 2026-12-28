// slide-20.js — 为什么选 Calico v3.32+ 与 Pod 网段一致（对齐 v1.38）
const { C, FONT, sectionTitle, card, warnBar, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 21, title: "为什么选 Calico · Pod 网段必须一致" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "为什么选 Calico v3.32+ · 网段铁律", C.bgLight, "CNI 选型");
    s.addText("本课程为什么选 Calico v3.32+", {
      x: 0.6, y: 1.15, w: 5.3, h: 0.3,
      fontSize: 13.5, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0
    });
    const reasons = [
      "性能与模型：BGP 三层路由直通（无隧道封装开销，按需可选 VXLAN overlay）",
      "NetworkPolicy：第 9 章微隔离实验刚需——Flannel 不支持，Calico 原生支持",
      "生产主流：社区活跃、排障资料丰富，学完可直接迁移至企业生产环境",
      "版本对齐：全面衔接 Kubernetes v1.38 + containerd 2.2（配套实验 01）",
    ];
    reasons.forEach((r, i) => {
      const y = 1.54 + i * 0.64;
      card(s, 0.6, y, 5.25, 0.56, i % 2 ? C.accent : C.primary);
      s.addText(r, {
        x: 0.85, y, w: 4.82, h: 0.56,
        fontSize: 11, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });

    card(s, 6.08, 1.54, 3.32, 2.48, C.accentWarm);
    s.addText("CALICO_IPV4POOL_CIDR\n必须等于 --pod-network-cidr", {
      x: 6.32, y: 1.66, w: 2.86, h: 0.56,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.accentWarm, margin: 0, lineSpacingMultiple: 1.2
    });
    s.addText("kubeadm init 声明的是集群级 Pod 网段约定，而 Calico IP Pool 是实际分配 IP 的池子。\n\n若两者不一致，Pod 拿到的 IP 将落在约定网段之外，跨节点路由直接失灵！", {
      x: 6.32, y: 2.3, w: 2.86, h: 1.15,
      fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.3
    });
    s.addText("⚠ CNI 安装头号高频故障点", {
      x: 6.32, y: 3.55, w: 2.86, h: 0.3,
      fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0
    });

    calloutBar(s, "选型对比：Flannel 适合极简学习；Calico v3.32+ 兼顾性能与 NetworkPolicy；Cilium（eBPF）适合超大规模可观测场景。", 4.24);
    warnBar(s, "排查提示：安装 Calico 后若出现 0/1 Running 或节点 NotReady，优先检查 Pod 网段一致性及 Tigera Operator 日志。", 4.8);
  }
};
