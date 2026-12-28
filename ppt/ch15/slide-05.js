// slide-05.js — 分隔页 02
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 5, title: "指标（Metrics）与告警设计" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "02", "指标（Metrics）与告警设计", [
      "边界清晰：metrics-server（实时/HPA）vs Prometheus（历史/告警/大盘）",
      "Prometheus 采集架构：kube-state-metrics + node-exporter + /metrics",
      "PromQL 高频查询、ServiceMonitor 与高基数陷阱",
      "RED / USE 黄金指标与 Alertmanager 防疲劳收敛设计"
    ]);
  }
};
