// slide-16.js — 分布式追踪瀑布图与 OTel 三段式 Pipeline
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 16, title: "分布式追踪与 OTel Pipeline" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "分布式追踪（Trace / Span）与 OTel Pipeline", C.bgLight, "慢在哪一环");

    // 瀑布调用链重绘
    archBox(s, 0.55, 1.18, 1.55, 0.78, "用户请求", "traceparent\ntraceID 贯穿", "slate");
    arrowRight(s, 2.15, 1.46, 0.3, "", C.primary);
    archBox(s, 2.5, 1.18, 1.7, 0.78, "Envoy Gateway", "span: 5ms\nTLS 终止", "blue");
    arrowRight(s, 4.25, 1.46, 0.3, "", C.primary);
    archBox(s, 4.6, 1.18, 1.9, 0.78, "order-api", "span: 120ms\n核心下单", "blue");
    arrowRight(s, 6.55, 1.46, 0.3, "SQL", C.danger);
    archBox(s, 6.9, 1.18, 2.55, 0.78, "MySQL（瓶颈！）", "span: 95ms · 占 79%\n慢查询/缺索引", "red");

    // 下游并行分支：库存服务
    arrowDown(s, 5.44, 2.0, 0.24, "", C.accent);
    archBox(s, 4.6, 2.28, 1.9, 0.62, "stock-api", "span: 40ms（正常）", "green");
    s.addText("尾部采样 (Tail Sampling)：正常请求留 1%，报错 / 慢请求 100% 保留", {
      x: 6.72, y: 2.34, w: 2.7, h: 0.5,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.danger, valign: "middle", margin: 0
    });

    // OTel Collector 最小 YAML 骨架
    s.addText("OTel Collector 最小三段式配置（receivers → processors → exporters）：", {
      x: 0.55, y: 3.06, w: 8.9, h: 0.26,
      fontSize: 11.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.55, 3.36, 8.9, 1.24,
      "receivers:  { otlp: { protocols: { grpc: { endpoint: 0.0.0.0:4317 } } } }\n" +
      "processors: { batch: {}, k8sattributes: {}, memory_limiter: { limit_mib: 512 } }\n" +
      "exporters:\n" +
      "  otlphttp/prometheus: { endpoint: http://prometheus:9090/api/v1/otlp }\n" +
      "  otlphttp/loki:       { endpoint: http://loki:3100/otlp }\n" +
      "  otlp/tempo:          { endpoint: tempo:4317 }",
      9.2
    );

    calloutBar(s, "k8sattributes 处理器自动注入 namespace / pod / node 标签，无需业务代码手工拼接集群元数据。", 4.76);
    slideFooter(s, "第 15 章 · 可观测性：监控、日志与事件");
  }
};
