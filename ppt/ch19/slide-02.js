// slide-02.js — 学习目标（v4.0）
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "K8s v1.38");
    const goals = [
      "理解可观测性四大信号（指标 / 日志 / 追踪 / 事件）的分工与协同关系",
      "区分实时指标（metrics-server / kubectl top）与 Prometheus + kube-state-metrics",
      "掌握 PromQL 高频查询、ServiceMonitor 声明与高基数标签风险",
      "应用 RED（业务）与 USE（资源）黄金指标，设计 Alertmanager 告警收敛规则",
      "理解 stdout/stderr 日志唯一标准、DaemonSet vs Sidecar 与 Loki vs ES 选型",
      "区分 Kubernetes 事件（短期流水账）与审计日志（API Server 安全合规记录）",
      "掌握 OpenTelemetry Collector + Prometheus + Loki + Tempo + Grafana 现代落地栈",
    ];
    goals.forEach((g, i) => {
      const y = 1.2 + i * 0.56;
      numBadge(s, 0.7, y + 0.04, i + 1);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.48,
        fontSize: 12.8, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    slideFooter(s, "第 19 章 · 可观测性：监控、日志与事件");
  }
};
