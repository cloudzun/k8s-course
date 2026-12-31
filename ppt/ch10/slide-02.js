// slide-02.js — 学习目标
const { C, FONT, sectionTitle, numBadge, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "实验 10 配套");
    const goals = [
      "掌握 Gateway API 三层角色分离模型（GatewayClass / Gateway / HTTPRoute），实现 TLS 终止与原生金丝雀分流",
      "掌握标准 networking.k8s.io/v1 Ingress 的 ingressClassName、pathType 与 TLS 终止，以及平滑迁移路径",
      "设计基于 NetworkPolicy 的白名单隔离策略，准确区分 AND / OR 语义并避开 Egress DNS 放行陷阱",
      "理解云节点 IMDS（169.254.169.254/32）SSRF 凭据窃取原理，结合 IMDSv2 与 Egress 策略精准阻断",
      "端到端走查“外部用户 → Gateway / Ingress → Service → Pod → 数据库”全链路并分层二分定位故障",
    ];
    goals.forEach((g, i) => {
      const y = 1.18 + i * 0.66;
      numBadge(s, 0.7, y + 0.06, i + 1);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.54,
        fontSize: 11.8, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.2,
      });
    });
    warnBar(s, "考核域覆盖：CKA 域 3（20%）· CKAD 域 5（20%）· CKS 域 1 / Ingress + TLS 与元数据保护（15%）。", 4.76);
    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
