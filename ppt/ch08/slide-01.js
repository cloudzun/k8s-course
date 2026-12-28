// slide-01.js — 第 8 章封面（v3.0 现代云原生 + ESO / CSI）
const { C, SHAPE, FONT, topAccentBar, bottomAccentBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "cover", index: 1, title: "配置管理：ConfigMap 与 Secret" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.darkBg };
    topAccentBar(s, C.cyan);
    bottomAccentBar(s, C.primary);
    // 右侧深蓝装饰面板
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 1.4, h: 5.505, fill: { color: "1E3A8A" } });
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 0.06, h: 5.505, fill: { color: C.cyan } });
    // 顶部徽章
    pillTag(s, 0.9, 0.78, 1.55, "CHAPTER 08", "1E3A8A", "93C5FD");
    pillTag(s, 2.6, 0.78, 2.2, "K8s v1.38 · ESO / CSI", "064E3B", "6EE7B7");
    pillTag(s, 4.95, 0.78, 1.85, "CKA 域 1 / 2", "312E81", "C7D2FE");
    // 主标题
    s.addShape(SHAPE.RECT, { x: 0.9, y: 1.45, w: 0.07, h: 1.95, fill: { color: C.cyan } });
    s.addText("配置管理：ConfigMap 与 Secret", {
      x: 1.2, y: 1.45, w: 7.1, h: 0.9,
      fontSize: 32, fontFace: FONT.SANS, bold: true, color: C.textLight, margin: 0, valign: "middle"
    });
    s.addText("配置外部化 · ..data 原子热更新 · subPath 避坑 · Secret 安全边界 · ESO vs CSI Driver", {
      x: 1.2, y: 2.48, w: 7.1, h: 0.8,
      fontSize: 14.5, fontFace: FONT.SANS, color: "CBD5E1", margin: 0, lineSpacingMultiple: 1.35
    });
    // 底部信息条
    s.addShape(SHAPE.RECT, { x: 0.9, y: 4.35, w: 7.3, h: 0.02, fill: { color: "334155" } });
    s.addText("Kubernetes 容器云原生实战课程 v3.0   |   配套：实验 06（配置管理）", {
      x: 0.9, y: 4.55, w: 7.3, h: 0.4,
      fontSize: 11.5, fontFace: FONT.SANS, color: "94A3B8", margin: 0, valign: "middle"
    });
  }
};
