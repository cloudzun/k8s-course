// slide-01.js — 第 17 章封面
"use strict";
const { C, SHAPE, FONT, topAccentBar, bottomAccentBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "cover", index: 1, title: "运行时威胁检测与应急取证" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.darkBg };
    topAccentBar(s, C.cyan);
    bottomAccentBar(s, C.primary);
    // 右侧深蓝装饰面板
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 1.4, h: 5.505, fill: { color: "1E3A8A" } });
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 0.06, h: 5.505, fill: { color: C.cyan } });
    // 顶部徽章
    pillTag(s, 0.9, 0.78, 1.65, "CHAPTER 17", "1E3A8A", "93C5FD");
    pillTag(s, 2.7, 0.78, 2.35, "K8s v1.38 · Falco 0.44", "064E3B", "6EE7B7");
    pillTag(s, 5.2, 0.78, 1.95, "CKS 域 6（20%）", "312E81", "C7D2FE");
    // 主标题
    s.addShape(SHAPE.RECT, { x: 0.9, y: 1.5, w: 0.07, h: 2.0, fill: { color: C.cyan } });
    s.addText("运行时威胁检测\n与应急取证", {
      x: 1.2, y: 1.48, w: 7.1, h: 1.25,
      fontSize: 36, fontFace: FONT.SANS, bold: true, color: C.textLight,
      margin: 0, valign: "middle", lineSpacingMultiple: 1.15,
    });
    s.addText("Falco modern eBPF · 规则与降噪 · MITRE 攻击链 · 节点取证 · 不可变性 · Audit jq 溯源", {
      x: 1.2, y: 2.86, w: 7.1, h: 0.72,
      fontSize: 13.8, fontFace: FONT.SANS, color: "CBD5E1",
      margin: 0, lineSpacingMultiple: 1.35,
    });
    // 底部信息条
    s.addShape(SHAPE.RECT, { x: 0.9, y: 4.35, w: 7.3, h: 0.02, fill: { color: "334155" } });
    s.addText("Kubernetes 容器云原生实战课程 v4.0   |   配套：实验 17（运行时威胁检测、不可变性与应急取证）", {
      x: 0.9, y: 4.55, w: 7.3, h: 0.4,
      fontSize: 11, fontFace: FONT.SANS, color: "94A3B8", margin: 0, valign: "middle",
    });
  },
};
