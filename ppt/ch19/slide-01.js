// slide-01.js — 第 19 章封面（v4.0 现代云原生设计系统）
const { C, SHAPE, FONT, topAccentBar, bottomAccentBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "cover", index: 1, title: "可观测性：监控、日志与事件" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.darkBg };
    topAccentBar(s, C.cyan);
    bottomAccentBar(s, C.primary);
    // 右侧深蓝装饰面板
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 1.4, h: 5.505, fill: { color: "1E3A8A" } });
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 0.06, h: 5.505, fill: { color: C.cyan } });
    // 顶部徽章
    pillTag(s, 0.9, 0.78, 1.55, "CHAPTER 19", "1E3A8A", "93C5FD");
    pillTag(s, 2.6, 0.78, 2.35, "K8s v1.38 · OTel + LGTM", "064E3B", "6EE7B7");
    pillTag(s, 5.1, 0.78, 1.95, "Core · CKA · CKAD", "312E81", "C7D2FE");
    // 主标题
    s.addShape(SHAPE.RECT, { x: 0.9, y: 1.45, w: 0.07, h: 1.95, fill: { color: C.cyan } });
    s.addText("可观测性：监控、日志与事件", {
      x: 1.2, y: 1.45, w: 7.1, h: 0.9,
      fontSize: 34, fontFace: FONT.SANS, bold: true, color: C.textLight, margin: 0, valign: "middle"
    });
    s.addText("四大信号全景 · Prometheus & RED/USE · stdout 日志与 Loki · OpenTelemetry 统一栈", {
      x: 1.2, y: 2.48, w: 7.1, h: 0.8,
      fontSize: 15, fontFace: FONT.SANS, color: "CBD5E1", margin: 0, lineSpacingMultiple: 1.35
    });
    // 底部信息条
    s.addShape(SHAPE.RECT, { x: 0.9, y: 4.35, w: 7.3, h: 0.02, fill: { color: "334155" } });
    s.addText("Kubernetes 容器云原生实战课程 v4.0   |   配套：实验 07 / 20 / 19（监控与告警实战）", {
      x: 0.9, y: 4.55, w: 7.3, h: 0.4,
      fontSize: 11.5, fontFace: FONT.SANS, color: "94A3B8", margin: 0, valign: "middle"
    });
  }
};
