// slide-13.js — 分隔页 04
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 13, title: "事件 · 审计 · OpenTelemetry 落地栈" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "04", "事件 · 审计 · OpenTelemetry 落地栈", [
      "Events（短期对象变化流水）vs Audit Logs（API Server 安全审计）",
      "OpenTelemetry + Prometheus + Loki + Tempo + Grafana 统一架构",
      "分布式追踪（Trace / Span）与 OTel 三段式 Pipeline",
      "四信号实战联动走查：502 故障快速闭环定位"
    ]);
  }
};
