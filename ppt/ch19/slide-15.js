// slide-15.js — 现代落地栈：OpenTelemetry + Prometheus + Loki + Tempo + Grafana（archBox + 矢量箭头重绘）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 15, title: "OTel + Prometheus + Loki/Tempo + Grafana" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "现代落地栈：OTel + Prometheus + Loki/Tempo + Grafana", C.bgWhite, "CNCF 标准");

    // 顶行：业务 Pod -> OTel Collector -> 后端三件套
    archBox(s, 0.55, 1.18, 2.15, 1.38, "业务 Pod（统一埋点）", "OTel SDK / 自动插桩\n透传 W3C traceparent\n只输出 OTLP 协议", "green");
    arrowRight(s, 2.76, 1.76, 0.42, "OTLP\n:4317", C.primary);

    // OTel Collector 虚框/强调框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 3.24, y: 1.1, w: 3.15, h: 1.54, rectRadius: 0.08,
      fill: { color: C.bgWarn }, line: { color: C.accentWarm, width: 1.5 }
    });
    s.addText("OTel Collector（统一解耦网关）", {
      x: 3.36, y: 1.18, w: 2.9, h: 0.26,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: "92400E", align: "center", margin: 0
    });
    archBox(s, 3.38, 1.5, 0.88, 0.96, "Receivers", "OTLP\nfilelog\nkubelet", "amber");
    archBox(s, 4.38, 1.5, 0.88, 0.96, "Processors", "batch\nk8sattrs\n尾采样", "amber");
    archBox(s, 5.38, 1.5, 0.88, 0.96, "Exporters", "路由分发\n零代码\n切后端", "amber");

    // 向右分流至 LGTM 后端
    arrowRight(s, 6.46, 1.38, 0.42, "", C.primary);
    archBox(s, 6.94, 1.08, 2.51, 0.56, "Prometheus / Mimir", "Metrics 时序库（PromQL）", "blue");
    arrowRight(s, 6.46, 1.82, 0.42, "", C.accent);
    archBox(s, 6.94, 1.72, 2.51, 0.56, "Grafana Loki", "Logs 低成本存储（LogQL）", "green");
    arrowRight(s, 6.46, 2.28, 0.42, "", C.cyan);
    archBox(s, 6.94, 2.36, 2.51, 0.56, "Grafana Tempo", "Traces 分布式追踪（TraceQL）", "cyan");

    // 向下汇聚至 Grafana
    arrowDown(s, 8.08, 2.98, 0.28, "一键关联跳转", C.primary);
    archBox(s, 0.55, 3.34, 8.9, 0.66, "Grafana 统一可观测性平台（LGTM 关联闭环）", "同一 traceID 串联：PromQL 发现 5xx 飙升 → 点击 Exemplar 跳 Tempo 瀑布图 → 一键拉取 Loki 报错日志", "blue");

    // 底部对比说明：三种查询语言
    const qs = [
      { t: "PromQL（指标）", d: "rate / histogram_quantile 查趋势与告警", c: C.primary },
      { t: "LogQL（日志）", d: "{app=\"api\"} | json | status>=500", c: C.accent },
      { t: "TraceQL（追踪）", d: "{status=error && duration>500ms}", c: C.cyan },
    ];
    qs.forEach((q, i) => {
      const x = 0.55 + i * 3.05;
      s.addShape(SHAPE.ROUND_RECT, { x, y: 4.14, w: 2.8, h: 0.5, rectRadius: 0.06, fill: { color: C.bgCard }, line: { color: q.c, width: 0.9 } });
      s.addText(`${q.t}：${q.d}`, {
        x: x + 0.1, y: 4.16, w: 2.6, h: 0.46,
        fontSize: 9.2, fontFace: FONT.SANS, color: C.textDark, align: "center", valign: "middle", margin: 0
      });
    });

    calloutBar(s, "核心价值：应用只接入一次 OpenTelemetry (OTLP)，后端替换 Jaeger→Tempo 或 ES→Loki 业务代码零改动。", 4.76);
    slideFooter(s, "第 19 章 · 可观测性：监控、日志与事件");
  }
};
