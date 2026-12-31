// slide-19.js — 实验演练指引（实验 20）
const { C, SHAPE, FONT, sectionTitle, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "labs", index: 19, title: "实验演练指引" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "实验演练指引：实验 20“故障排查与可靠性”", C.bgWhite, "动手实战");
    const labs = [
      { t: "Lab 1 排查三板斧", d: "describe / logs --previous / get events 标准取证动作" },
      { t: "Lab 2 镜像与退出码排查", d: "ImagePullBackOff + CrashLoopBackOff 退出码 127 / 137 定位" },
      { t: "Lab 3 节点 NotReady 排查", d: "kubelet 服务状态与 journalctl 日志定位修复" },
      { t: "Lab 4 Service / DNS 排查", d: "selector 标签错 → EndpointSlice 为空 → 503 修复闭环" },
      { t: "Lab 5 可靠性工程演练", d: "滚动更新 0/1 调优 + preStop 优雅下线 + PDB 实测验证" },
    ];
    labs.forEach((L, i) => {
      const y = 1.24 + i * 0.66;
      s.addShape(SHAPE.ROUND_RECT, { x: 0.55, y, w: 8.9, h: 0.56, rectRadius: 0.06, fill: { color: C.bgLight }, line: { color: C.borderLight, width: 0.8 } });
      numBadge(s, 0.72, y + 0.07, i + 1, C.primary);
      s.addText(L.t, {
        x: 1.32, y: y + 0.04, w: 3.1, h: 0.48,
        fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.primaryDark, valign: "middle", margin: 0
      });
      s.addText(L.d, {
        x: 4.3, y: y + 0.04, w: 4.95, h: 0.48,
        fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "Lab 1–4 练“出事怎么查”，Lab 5 练“怎么不出事”——合起来就是 CKA 域 5（30%）的完整硬实力。", 4.74);
    slideFooter(s, "第 20 章 · 故障排查与可靠性");
  }
};
