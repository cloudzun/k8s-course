// slide-06.js — metrics-server vs Prometheus 边界对比
const { C, FONT, sectionTitle, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 6, title: "metrics-server vs Prometheus" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "metrics-server vs Prometheus 定位边界", C.bgLight, "实验 05 Lab 1");
    codeBlock(s, 0.55, 1.08, 8.9, 0.72,
      "kubectl top node            # 查看节点实时 CPU / 内存用量（依赖 metrics-server）\n" +
      "kubectl top pod -A --sort-by=memory   # 迅速发现内存消耗最高的 Pod", 10.2
    );

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.5, color: C.primaryDark, bold: true, align: "center", valign: "middle" });
    const rows = [
      [{ text: "对比维度", options: hdr }, { text: "metrics-server", options: hdr }, { text: "Prometheus 监控体系", options: hdr }],
      [{ text: "核心定位", options: mkF(0) }, { text: "轻量实时快照，供 kubectl top / HPA 消费", options: celA }, { text: "生产级历史时序库、PromQL、告警与大盘", options: celA }],
      [{ text: "数据保留", options: mkF(1) }, { text: "仅内存保留当前窗口（无历史趋势）", options: celB }, { text: "本地 TSDB + 远程存储（天/月/年）", options: celB }],
      [{ text: "指标覆盖", options: mkF(0) }, { text: "仅节点 / Pod 的 CPU 与内存", options: celA }, { text: "资源 + K8s 对象状态 + 业务自定义 RED", options: celA }],
      [{ text: "告警能力", options: mkF(1) }, { text: "无告警功能", options: celB }, { text: "原生规则评估 + Alertmanager 分组/抑制", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.98, w: 8.9, colW: [1.65, 3.55, 3.7],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.48,
    });

    calloutBar(s, "补充角色：kube-state-metrics 把 Deployment 期望副本、Pod 状态等“对象元数据”暴露为 Prometheus 指标。", 4.74);
    slideFooter(s, "第 15 章 · 可观测性：监控、日志与事件");
  }
};
