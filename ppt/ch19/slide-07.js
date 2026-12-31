// slide-07.js — Prometheus 监控体系架构（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 7, title: "Prometheus 监控体系架构" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "完整监控：Prometheus 生态架构", C.bgWhite, "kube-prometheus-stack");
    s.addText("拉模式（Scrape）定期抓取多源指标，统一入库 TSDB 并驱动告警与可视化大盘：", {
      x: 0.55, y: 1.06, w: 8.9, h: 0.3,
      fontSize: 12, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });

    // 左侧：四类指标源
    archBox(s, 0.55, 1.48, 2.35, 0.65, "kubelet / cAdvisor", "容器 CPU / 内存 / 网络", "slate");
    archBox(s, 0.55, 2.23, 2.35, 0.65, "node-exporter", "宿主机磁盘 / IO / 负载", "slate");
    archBox(s, 0.55, 2.98, 2.35, 0.65, "kube-state-metrics", "对象状态 / Pending / 副本差", "cyan");
    archBox(s, 0.55, 3.73, 2.35, 0.65, "业务 Pod /metrics", "QPS / 错误率 / 延迟直方图", "green");

    arrowRight(s, 2.98, 2.8, 0.58, "Scrape\n(Pull)", C.primary);

    // 中间：Prometheus 核心
    archBox(s, 3.64, 2.02, 2.45, 1.8, "Prometheus Server", "TSDB 时序数据库\nPromQL 查询引擎\nServiceMonitor 自动发现\n告警规则周期评估", "blue");

    // 右侧：告警 + 可视化
    arrowRight(s, 6.18, 2.38, 0.52, "触发", C.danger);
    archBox(s, 6.78, 1.82, 2.67, 1.15, "Alertmanager", "分级路由 · for 防抖\ngroup_by 分组 · inhibit 抑制\n推送钉钉 / Slack / 电话", "red");

    arrowRight(s, 6.18, 3.35, 0.52, "PromQL", C.accent);
    archBox(s, 6.78, 3.12, 2.67, 1.15, "Grafana 可视化", "集群大盘 / RED 业务面板\n变量下钻 & 联动 Loki/Tempo", "green");

    calloutBar(s, "生产推荐：直接通过 Helm 部署 kube-prometheus-stack（一键集成 Prometheus + Grafana + Alertmanager + Exporter）。", 4.74);
    slideFooter(s, "第 15 章 · 可观测性：监控、日志与事件");
  }
};
