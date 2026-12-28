// slide-12.js — 日志收集模式与 Loki vs ES 选型
const { C, FONT, sectionTitle, card, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "compare", index: 12, title: "日志收集模式与 Loki vs ES" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "日志收集模式：DaemonSet vs Sidecar & Loki", C.bgWhite, "云原生日志栈");

    card(s, 0.55, 1.15, 4.3, 1.9, C.primary);
    s.addText("DaemonSet 收集（每节点 1 个 · 主流）", {
      x: 0.8, y: 1.28, w: 3.85, h: 0.3,
      fontSize: 12.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText(
      "OTel Collector / Fluent Bit / Promtail 以 DaemonSet 部署，统一读 /var/log/containers/ 并推送至 Loki / ES。\n\n" +
      "优点：应用零侵入、资源开销极低、统一治理。",
      { x: 0.8, y: 1.64, w: 3.85, h: 1.26, fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0 }
    );

    card(s, 5.15, 1.15, 4.3, 1.9, C.accent);
    s.addText("Sidecar 收集（每 Pod 1 个 · 遗留场景）", {
      x: 5.4, y: 1.28, w: 3.85, h: 0.3,
      fontSize: 12.2, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    s.addText(
      "Pod 内主容器写本地文件卷（emptyDir），Sidecar 容器读文件并转发至 stdout 或集中存储。\n\n" +
      "取舍：专治“只写文件不打 stdout”的老应用，但多占资源。",
      { x: 5.4, y: 1.64, w: 3.85, h: 1.26, fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0 }
    );

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.2 };
    const cel = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    const celW = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    s.addTable([
      [{ text: "存储后端", options: hdr }, { text: "索引特点与成本", options: hdr }, { text: "适用场景", options: hdr }],
      [{ text: "Grafana Loki", options: cel }, { text: "仅索引低基数标签 + 对象存储压缩，省 5–10× 成本", options: cel }, { text: "云原生首选，与 Prometheus/Tempo 同屏联动", options: cel }],
      [{ text: "Elasticsearch", options: celW }, { text: "全文倒排索引，查询快但内存与磁盘开销大", options: celW }, { text: "重度全文检索、复杂合规分析场景", options: celW }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 3.22, w: 8.9, colW: [1.65, 3.8, 3.45],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.42,
    });

    codeBlock(s, 0.55, 4.18, 8.9, 0.44,
      "LogQL 示例：{namespace=\"prod\", app=\"order-api\"} | json | status >= 500 | line_format \"{{.trace_id}} {{.msg}}\"",
      9.4
    );

    calloutBar(s, "选型共识：默认 DaemonSet + stdout + Grafana Loki（低成本 + 与 LGTM 生态无缝联动）。", 4.76);
    slideFooter(s, "第 15 章 · 可观测性：监控、日志与事件");
  }
};
