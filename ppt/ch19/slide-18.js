// slide-18.js — 本章小结
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 18, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结", C.bgLight, "v1.38 核心回顾");
    const items = [
      "四大信号协同：Metrics（异常吗）/ Logs（说了啥）/ Traces（慢在哪）/ Events（发生了啥）",
      "指标边界：metrics-server 供实时 top / HPA；Prometheus + kube-state-metrics 负责历史趋势与告警",
      "黄金指标与防疲劳：对外 RED、对内 USE；Alertmanager 必须配 for 防抖、group_by 分组与 inhibit 抑制",
      "日志标准：stdout/stderr 唯一标准，默认 DaemonSet + Loki（低成本 + LogQL），Sidecar 仅救遗留文件日志",
      "事件与审计：Events 默认约 1 小时回收（排障趁热看）；Audit 记录 API Server 安全操作（默认关闭）",
      "现代落地栈：OTel Collector (OTLP) 统一采集解耦 → Prometheus + Loki + Tempo + Grafana 一键关联跳转",
    ];
    items.forEach((g, i) => {
      const y = 1.22 + i * 0.62;
      numBadge(s, 0.65, y + 0.05, i + 1);
      s.addText(g, {
        x: 1.28, y, w: 8.1, h: 0.56,
        fontSize: 12.2, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    s.addText("下一章衔接：第 20 章《故障排查与可靠性》（CKA 最高权重 30% 域）——整合数据信号，打造五层排障决策树。", {
      x: 0.6, y: 4.98, w: 8.8, h: 0.3,
      fontSize: 11, fontFace: FONT.SANS, italic: true, color: C.textMid, margin: 0
    });
    slideFooter(s, "第 19 章 · 可观测性：监控、日志与事件");
  }
};
