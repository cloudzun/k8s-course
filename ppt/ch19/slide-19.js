// slide-19.js — 思考题（考前自测）
const { C, FONT, SHAPE, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 19, title: "思考题（自测）" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题（考前自测）", C.bgWhite, "终极演练");
    const qs = [
      "在 PSI 远程桌面中，每题开考前最先做的两个动作是什么？允许打开哪 4 个官方白名单域名？",
      "HTTPRoute 出现 Accepted=False 或 ResolvedRefs=False 时，各自优先排查哪 2 个字段？",
      "写出一道“只读 default ns Pod 与日志”的 RBAC 完整命令序列（含 auth can-i 验证）。",
      "不看资料写出 etcd 快照备份、查看状态、恢复并修改静态 Pod 的关键步骤。",
      "120 分钟 17 题，某道题卡壳 8 分钟毫无头绪，你的时间止损策略是什么？",
      "列出 6 个 v1.37/v1.38（含 Helm v4）与旧教程的关键语法或生态差异。",
    ];
    qs.forEach((q, i) => {
      const y = 1.15 + i * 0.57;
      s.addShape(SHAPE.ELLIPSE, { x: 0.68, y: y + 0.08, w: 0.36, h: 0.36, fill: { color: C.primary } });
      s.addText(String(i + 1), {
        x: 0.68, y: y + 0.08, w: 0.36, h: 0.36,
        fontSize: 11.5, fontFace: FONT.SANS, color: C.textLight, bold: true,
        align: "center", valign: "middle", margin: 0
      });
      s.addText(q, {
        x: 1.2, y, w: 8.2, h: 0.52,
        fontSize: 12, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "祝考试顺利！全部 6 题折叠参考答案见教材 textbook/ch19-cka-exam-guide.md 末尾。", 4.76);
    slideFooter(s, "第 19 章 新版 CKA 考试指南 · Kubernetes 容器云原生实战课程 v3.0");
  }
};
