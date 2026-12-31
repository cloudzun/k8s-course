// slide-01.js — 第 21 章封面（v4.0 现代云原生 + Helm v4.3）
const { C, SHAPE, FONT, topAccentBar, bottomAccentBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "cover", index: 1, title: "Helm v4 与 Kustomize" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.darkBg };
    topAccentBar(s, C.cyan);
    bottomAccentBar(s, C.primary);

    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 1.4, h: 5.505, fill: { color: "1E3A8A" } });
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 0.06, h: 5.505, fill: { color: C.cyan } });

    pillTag(s, 0.9, 0.78, 1.55, "CHAPTER 21", "1E3A8A", "93C5FD");
    pillTag(s, 2.6, 0.78, 2.3, "K8s v1.38 · Helm v4.3", "064E3B", "6EE7B7");
    pillTag(s, 5.05, 0.78, 2.1, "Core · CKA · CKAD", "312E81", "C7D2FE");

    s.addShape(SHAPE.RECT, { x: 0.9, y: 1.45, w: 0.07, h: 1.95, fill: { color: C.cyan } });
    s.addText("Helm v4 与 Kustomize", {
      x: 1.2, y: 1.45, w: 7.1, h: 0.9,
      fontSize: 36, fontFace: FONT.SANS, bold: true, color: C.textLight, margin: 0, valign: "middle"
    });
    s.addText("OCI Chart 渲染流程 · v3→v4 迁移 · Kustomize Overlay · GitOps 持续交付闭环", {
      x: 1.2, y: 2.48, w: 7.1, h: 0.8,
      fontSize: 15, fontFace: FONT.SANS, color: "CBD5E1", margin: 0, lineSpacingMultiple: 1.35
    });

    s.addShape(SHAPE.RECT, { x: 0.9, y: 4.35, w: 7.3, h: 0.02, fill: { color: "334155" } });
    s.addText("Kubernetes 容器云原生实战课程 v4.0   |   配套：实验 21（Helm v4 与 Kustomize）", {
      x: 0.9, y: 4.55, w: 7.3, h: 0.4,
      fontSize: 11.5, fontFace: FONT.SANS, color: "94A3B8", margin: 0, valign: "middle"
    });
  }
};
