// slide-02.js — 学习目标
const { C, FONT, sectionTitle, numBadge, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "实验 09 配套");
    const goals = [
      "准确画出集群四层网络模型（节点 / Pod / Service / 集群外部），并说明各层网段与 CNI 选型依据",
      "解释 Service 的底层机制：EndpointSlice 动态维护后端 + kube-proxy 同步内核规则（iptables / IPVS / nftables）",
      "对比 Service 四种类型与 Headless Service，能依据业务场景与源 IP 保留需求做出合理选型",
      "掌握多端口 Service 命名规则与 targetPort 引用容器端口名的解耦实践",
      "掌握 CoreDNS 集群内与跨命名空间解析规则、ndots:5 放大效应与 DNS 排障方法",
    ];
    goals.forEach((g, i) => {
      const y = 1.18 + i * 0.66;
      numBadge(s, 0.7, y + 0.06, i + 1);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.54,
        fontSize: 12.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.2,
      });
    });
    warnBar(s, "考核域覆盖：CKA 域 3（服务与网络 · 20%）· CKAD 域 5（服务与网络 · 20%）· 东西向网络基石。", 4.76);
    slideFooter(s, "第 9 章 集群内部网络、Service 与 CoreDNS · v4.0 (K8s v1.38)");
  },
};
