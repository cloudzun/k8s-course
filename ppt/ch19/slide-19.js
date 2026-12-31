// slide-19.js — 思考题
const { C, SHAPE, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 19, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题", C.bgWhite, "CKA 域 5 · 30%");
    const qs = [
      "Metrics、Logs、Traces、Events 各自回答什么问题？502 故障如何串联使用它们？",
      "metrics-server、kube-state-metrics 与 Prometheus 的职责边界分别是什么？",
      "为什么不能把 user_id / 动态 URL 放进 Prometheus 标签？（高基数后果）",
      "对外服务用 RED、对内节点用 USE——各自包含哪三个指标？",
      "为什么 Alertmanager 必须配置 inhibit_rules 与 group_by？",
      "OpenTelemetry Collector 如何实现“替换后端存储时业务代码零改动”？",
    ];
    qs.forEach((q, i) => {
      const y = 1.2 + i * 0.56;
      s.addShape(SHAPE.ELLIPSE, { x: 0.65, y: y + 0.05, w: 0.36, h: 0.36, fill: { color: C.primary } });
      s.addText(String(i + 1), {
        x: 0.65, y: y + 0.05, w: 0.36, h: 0.36,
        fontSize: 11.5, fontFace: FONT.SANS, color: C.textLight, bold: true,
        align: "center", valign: "middle", margin: 0
      });
      s.addText(q, {
        x: 1.2, y, w: 8.2, h: 0.48,
        fontSize: 12.2, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "CKA 考点标注：kubectl logs --previous、stdout 日志架构、get events、metrics-server / top 链路。", 4.74);
    slideFooter(s, "第 19 章 · 可观测性：监控、日志与事件");
  }
};
