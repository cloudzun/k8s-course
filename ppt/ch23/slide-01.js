// slide-01.js — 第 18 章封面（v3.0 现代云原生 + Gateway API）
const { C, SHAPE, FONT, topAccentBar, bottomAccentBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "cover", index: 1, title: "综合实战：WordPress 全流程" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.darkBg };
    topAccentBar(s, C.cyan);
    bottomAccentBar(s, C.primary);

    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 1.4, h: 5.505, fill: { color: "1E3A8A" } });
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 0.06, h: 5.505, fill: { color: C.cyan } });

    pillTag(s, 0.9, 0.78, 1.55, "CHAPTER 18", "1E3A8A", "93C5FD");
    pillTag(s, 2.6, 0.78, 2.35, "K8s v1.38 · Gateway API", "064E3B", "6EE7B7");
    pillTag(s, 5.1, 0.78, 2.0, "全书总装实战", "312E81", "C7D2FE");

    s.addShape(SHAPE.RECT, { x: 0.9, y: 1.45, w: 0.07, h: 1.95, fill: { color: C.cyan } });
    s.addText("综合实战：WordPress 全流程", {
      x: 1.2, y: 1.45, w: 7.15, h: 0.9,
      fontSize: 33, fontFace: FONT.SANS, bold: true, color: C.textLight, margin: 0, valign: "middle"
    });
    s.addText("Gateway API 生产架构 · 逐层总装 · 三层验证 · 规范清理 · Operator 调和循环", {
      x: 1.2, y: 2.48, w: 7.15, h: 0.8,
      fontSize: 15, fontFace: FONT.SANS, color: "CBD5E1", margin: 0, lineSpacingMultiple: 1.35
    });

    s.addShape(SHAPE.RECT, { x: 0.9, y: 4.35, w: 7.3, h: 0.02, fill: { color: "334155" } });
    s.addText("Kubernetes 容器云原生实战课程 v3.0   |   配套：实验 11（6 个 Lab，Envoy Gateway v1.10）", {
      x: 0.9, y: 4.55, w: 7.3, h: 0.4,
      fontSize: 11.5, fontFace: FONT.SANS, color: "94A3B8", margin: 0, valign: "middle"
    });
  }
};
