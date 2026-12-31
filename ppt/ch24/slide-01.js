// slide-01.js — 第 24 章封面
const { C, SHAPE, FONT, topAccentBar, bottomAccentBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "cover", index: 1, title: "云原生 AI 算力与异构调度" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.darkBg };
    topAccentBar(s, C.cyan);
    bottomAccentBar(s, C.primary);

    // 右侧深蓝装饰面板
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 1.4, h: 5.505, fill: { color: "1E3A8A" } });
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 0.06, h: 5.505, fill: { color: C.cyan } });

    // 顶部徽章
    pillTag(s, 0.9, 0.78, 1.55, "CHAPTER 24", "1E3A8A", "93C5FD");
    pillTag(s, 2.6, 0.78, 1.85, "选修·AI 算力", "064E3B", "6EE7B7");
    pillTag(s, 4.6, 0.78, 2.45, "K8s v1.38 · DRA GA", "312E81", "C7D2FE");

    // 主标题
    s.addShape(SHAPE.RECT, { x: 0.9, y: 1.45, w: 0.07, h: 1.95, fill: { color: C.cyan } });
    s.addText("云原生 AI 算力与异构调度", {
      x: 1.2, y: 1.45, w: 7.15, h: 0.9,
      fontSize: 34, fontFace: FONT.SANS, bold: true, color: C.textLight, margin: 0, valign: "middle"
    });
    s.addText("DRA 动态资源分配 · 可分区 GPU · Gang Scheduling · KEDA 推理弹性与 Dynamic Pods", {
      x: 1.2, y: 2.48, w: 7.15, h: 0.8,
      fontSize: 14.5, fontFace: FONT.SANS, color: "CBD5E1", margin: 0, lineSpacingMultiple: 1.35
    });

    // 底部信息条
    s.addShape(SHAPE.RECT, { x: 0.9, y: 4.35, w: 7.3, h: 0.02, fill: { color: "334155" } });
    s.addText("Kubernetes 容器云原生实战课程 · v4.0   |   配套：实验 24（可选·进阶，2 个 Lab）", {
      x: 0.9, y: 4.55, w: 7.3, h: 0.4,
      fontSize: 11.5, fontFace: FONT.SANS, color: "94A3B8", margin: 0, valign: "middle"
    });
  }
};
