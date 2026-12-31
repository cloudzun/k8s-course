// slide-21.js — 思考题
const { C, SHAPE, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 21, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题", C.bgWhite, "CKA 域 5 · 30%");
    const qs = [
      "线上遇到 503 Service Unavailable，请按五层排障框架与二分法写出完整排查步骤。",
      "CrashLoopBackOff 退出码 127、137、143 分别意味着什么？第一步该看哪个命令输出？",
      "精简 Distroless 容器没有 sh/curl，如何用 kubectl debug 临时容器共享网络排查？",
      "为什么优雅终止需要 preStop sleep？它解决了摘流量过程中的什么竞态问题？",
      "replicas=4 且 minAvailable=70% 时，ALLOWED DISRUPTIONS 是多少？节点断电受 PDB 保护吗？",
      "99.95% SLO 的月度 Error Budget 是多少分钟？预算耗尽时团队应该做什么？",
    ];
    qs.forEach((q, i) => {
      const y = 1.2 + i * 0.56;
      s.addShape(SHAPE.ELLIPSE, { x: 0.65, y: y + 0.05, w: 0.36, h: 0.36, fill: { color: C.primary } });
      s.addText(String(i + 1), {
        x: 0.65, y: y + 0.05, w: 0.36, h: 0.36,
        fontSize: 11.5, fontFace: FONT.SANS, color: C.textLight, bold: true,
        align: "center", valign: "middle", margin: 0
      });
      s.addText(q, {
        x: 1.2, y, w: 8.2, h: 0.48,
        fontSize: 12.2, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "CKA 域 5（30% 最高权重）：Events、退出码、debug、NotReady、EndpointSlice、PVC、RBAC、PDB、优雅终止。", 4.74);
    slideFooter(s, "第 16 章 · 故障排查与可靠性");
  }
};
