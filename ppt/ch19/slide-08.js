// slide-08.js — PromQL 极简实战与 ServiceMonitor
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 8, title: "PromQL 极简实战与 ServiceMonitor" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "PromQL 极简实战与 ServiceMonitor", C.bgLight, "高频查询");

    codeBlock(s, 0.55, 1.12, 8.9, 1.56,
      "# 1. 节点 CPU 使用率（rate 处理 Counter 计数器）\n" +
      "100 - (avg by (instance) (rate(node_cpu_seconds_total{mode=\"idle\"}[5m])) * 100)\n\n" +
      "# 2. 业务 HTTP 5xx 错误率（RED 黄金指标核心公式）\n" +
      "sum(rate(http_requests_total{app=\"order-api\",status=~\"5..\"}[5m])) / sum(rate(http_requests_total{app=\"order-api\"}[5m]))\n\n" +
      "# 3. P99 延迟（Histogram 分桶）\n" +
      "histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))",
      9.1
    );

    s.addText("Prometheus Operator 声明式抓取：ServiceMonitor 绑定目标 Service", {
      x: 0.55, y: 2.86, w: 8.9, h: 0.28,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.55, 3.18, 8.9, 1.4,
      "apiVersion: monitoring.coreos.com/v1\n" +
      "kind: ServiceMonitor\n" +
      "metadata:\n" +
      "  name: order-api\n" +
      "spec:\n" +
      "  selector: { matchLabels: { app: order-api } }\n" +
      "  endpoints: [{ port: metrics, path: /metrics, interval: 15s }]",
      9.5
    );

    warnBar(s, "高基数陷阱：严禁把 user_id / order_id / 动态 URL 放进指标标签，否则时间序列爆炸打爆 Prometheus 内存！", 4.74);
    slideFooter(s, "第 15 章 · 可观测性：监控、日志与事件");
  }
};
