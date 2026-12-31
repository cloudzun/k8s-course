// slide-04.js — 四大信号全景架构图（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 4, title: "指标 + 日志 + 追踪 + 事件 全景架构" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "可观测性全景：指标 + 日志 + 追踪 + 事件", C.bgWhite, "四大信号");

    // 顶层：信号源
    archBox(s, 0.55, 1.12, 2.75, 0.72, "业务容器 / 微服务", "stdout · /metrics · OTLP Trace", "green");
    archBox(s, 3.62, 1.12, 2.75, 0.72, "节点 / 运行时 (kubelet)", "CPU/内存/盘 · /var/log/containers", "slate");
    archBox(s, 6.7, 1.12, 2.75, 0.72, "控制面 (API Server)", "对象变化 Event · 审计 Audit", "blue");

    arrowDown(s, 1.82, 1.88, 0.28, "", C.primary);
    arrowDown(s, 4.9, 1.88, 0.28, "", C.cyan);
    arrowDown(s, 7.96, 1.88, 0.28, "", C.accentWarm);

    // 中层：四大信号管道
    archBox(s, 0.55, 2.22, 2.05, 1.12, "① Metrics 指标", "回答：现在异常吗？\nPrometheus / Mimir\nPromQL", "blue");
    archBox(s, 2.82, 2.22, 2.05, 1.12, "② Logs 日志", "回答：具体说了什么？\nLoki / ES\nLogQL", "green");
    archBox(s, 5.1, 2.22, 2.05, 1.12, "③ Traces 追踪", "回答：慢在哪一环？\nTempo / Jaeger\nTraceQL", "cyan");
    archBox(s, 7.38, 2.22, 2.07, 1.12, "④ Events 事件", "回答：对象发生了啥？\nAPI Server (保留~1h)\nget events", "amber");

    // 汇聚到 Grafana 统一平台
    arrowDown(s, 1.48, 3.38, 0.26, "", C.primary);
    arrowDown(s, 3.74, 3.38, 0.26, "", C.accent);
    arrowDown(s, 6.02, 3.38, 0.26, "", C.cyan);
    arrowDown(s, 8.3, 3.38, 0.26, "", C.accentWarm);

    archBox(s, 0.55, 3.7, 6.25, 0.82, "Grafana 统一可观测性平台（关联下钻闭环）", "通过 traceID / namespace / pod 标签实现：Metrics 告警 → Trace 慢跨度 → Log 报错堆栈一键跳转", "blue");
    arrowRight(s, 6.86, 4.0, 0.36, "", C.danger);
    archBox(s, 7.28, 3.7, 2.17, 0.82, "Alertmanager", "分组 · 抑制 · 静默\n值班通知 & Runbook", "red");

    calloutBar(s, "记忆口诀：Metrics 发现异常 → Events 锁定变化 → Traces 找慢跨度 → Logs 看报错细节（四信号互相印证）。", 4.74);
    slideFooter(s, "第 15 章 · 可观测性：监控、日志与事件");
  }
};
