// slide-04.js — 课程结尾（v4.0 三证合一现代云原生母版）
const { C, SHAPE, FONT, topAccentBar, bottomAccentBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "end", index: 4, title: "课程总结" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.darkBg };
    topAccentBar(s, C.cyan);
    bottomAccentBar(s, C.primary);

    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 1.4, h: 5.505, fill: { color: "1E3A8A" } });
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 0.06, h: 5.505, fill: { color: C.cyan } });

    pillTag(s, 0.9, 0.68, 1.9, "SUMMARY · v4.0", "1E3A8A", "93C5FD");
    pillTag(s, 2.95, 0.68, 2.65, "CKA + CKAD + CKS · 26 章", "064E3B", "6EE7B7");

    s.addShape(SHAPE.RECT, { x: 0.9, y: 1.28, w: 0.07, h: 2.85, fill: { color: C.accent } });
    s.addText("课程总结", {
      x: 1.2, y: 1.22, w: 7.0, h: 0.72,
      fontSize: 34, fontFace: FONT.SANS, bold: true, color: C.textLight, margin: 0, valign: "middle"
    });
    const pts = [
      "能力闭环：装得起、看得懂、排得了、守得住（从构建到运行时取证）",
      "现代技术栈：Gateway API · Traefik · Helm v4 · CRD/GitOps · DRA",
      "实操路线：23 本实验手册 1:1 对齐（130 个 Lab：必做 84 / 推荐 36 / 可选 10）",
      "三证合一：第 25 章 CKA & CKAD 双证冲刺 · 第 26 章 CKS 攻防速查",
    ];
    pts.forEach((p, i) => {
      const y = 2.12 + i * 0.52;
      s.addText("▸  " + p, {
        x: 1.24, y, w: 7.0, h: 0.44,
        fontSize: 13.2, fontFace: FONT.SANS, color: "E2E8F0", margin: 0, valign: "middle"
      });
    });

    s.addShape(SHAPE.RECT, { x: 0.9, y: 4.38, w: 7.3, h: 0.02, fill: { color: "334155" } });
    s.addText("谢谢学习 · 祝各位顺利拿下 CKA、CKAD 与 CKS 认证！", {
      x: 0.9, y: 4.58, w: 7.3, h: 0.48,
      fontSize: 17.5, fontFace: FONT.SANS, bold: true, color: "93C5FD", margin: 0, valign: "middle"
    });
  }
};
