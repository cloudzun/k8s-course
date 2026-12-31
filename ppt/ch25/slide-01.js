// slide-01.js — 第 25 章封面（v4.0 CKA & CKAD 双证 v1.37→v1.38）
const { C, SHAPE, FONT, topAccentBar, bottomAccentBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "cover", index: 1, title: "CKA & CKAD 双证考试指南" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.darkBg };
    topAccentBar(s, C.cyan);
    bottomAccentBar(s, C.primary);

    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 1.4, h: 5.505, fill: { color: "1E3A8A" } });
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 0.06, h: 5.505, fill: { color: C.cyan } });

    pillTag(s, 0.9, 0.78, 1.55, "CHAPTER 25", "1E3A8A", "93C5FD");
    pillTag(s, 2.6, 0.78, 2.35, "2026/2027 CKA & CKAD", "064E3B", "6EE7B7");
    pillTag(s, 5.1, 0.78, 2.0, "v1.37 → v1.38", "312E81", "C7D2FE");

    s.addShape(SHAPE.RECT, { x: 0.9, y: 1.45, w: 0.07, h: 1.95, fill: { color: C.cyan } });
    s.addText("CKA & CKAD 双证考试指南", {
      x: 1.2, y: 1.45, w: 7.1, h: 0.9,
      fontSize: 32, fontFace: FONT.SANS, bold: true, color: C.textLight, margin: 0, valign: "middle"
    });
    s.addText("PSI 白名单 · Gateway API · CKAD 五域速写卡 · Helm/CRD · kuberc · 版本避坑", {
      x: 1.2, y: 2.48, w: 7.1, h: 0.8,
      fontSize: 15, fontFace: FONT.SANS, color: "CBD5E1", margin: 0, lineSpacingMultiple: 1.35
    });

    s.addShape(SHAPE.RECT, { x: 0.9, y: 4.35, w: 7.3, h: 0.02, fill: { color: "334155" } });
    s.addText("Kubernetes 容器云原生实战课程 v4.0   |   配套：实验 01–23 全流程即题库", {
      x: 0.9, y: 4.55, w: 7.3, h: 0.4,
      fontSize: 11.5, fontFace: FONT.SANS, color: "94A3B8", margin: 0, valign: "middle"
    });
  }
};
