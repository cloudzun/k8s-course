// slide-04.js — 课程结尾（v3.0 现代云原生母版）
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

    pillTag(s, 0.9, 0.68, 1.9, "SUMMARY · v3.0", "1E3A8A", "93C5FD");
    pillTag(s, 2.95, 0.68, 2.45, "K8s v1.38 · Helm v4 · CKA", "064E3B", "6EE7B7");

    s.addShape(SHAPE.RECT, { x: 0.9, y: 1.28, w: 0.07, h: 2.85, fill: { color: C.accent } });
    s.addText("课程总结", {
      x: 1.2, y: 1.22, w: 7.0, h: 0.72,
      fontSize: 34, fontFace: FONT.SANS, bold: true, color: C.textLight, margin: 0, valign: "middle"
    });
    const pts = [
      "从容器原理到生产集群：装得起、看得懂、排得了、守得住",
      "现代云原生核心：声明式控制循环 · Gateway API · Helm v4 · GitOps",
      "动手路线：实验 01–14 全流程实战演练（98 个 Lab，分级推进）",
      "认证目标：2026/2027 新版 CKA 五大域全覆盖（域 5 排障占 30%）",
    ];
    pts.forEach((p, i) => {
      const y = 2.12 + i * 0.52;
      s.addText("▸  " + p, {
        x: 1.24, y, w: 7.0, h: 0.44,
        fontSize: 13.5, fontFace: FONT.SANS, color: "E2E8F0", margin: 0, valign: "middle"
      });
    });

    s.addShape(SHAPE.RECT, { x: 0.9, y: 4.38, w: 7.3, h: 0.02, fill: { color: "334155" } });
    s.addText("谢谢学习 · 祝各位顺利通过新版 CKA 认证！", {
      x: 0.9, y: 4.58, w: 7.3, h: 0.48,
      fontSize: 18, fontFace: FONT.SANS, bold: true, color: "93C5FD", margin: 0, valign: "middle"
    });
  }
};
