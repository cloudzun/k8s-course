// slide-14.js — 五大弹性工具选型对比矩阵
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 14, title: "五大弹性工具选型对比矩阵" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "五大弹性工具选型对比矩阵", C.bgWhite, "选型矩阵");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.5 };
    const mkC = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" });
    const mkK = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10, color: C.primary, bold: true, valign: "middle" });
    const rows = [
      [{ text: "工具", options: hdr }, { text: "扩缩维度", options: hdr }, { text: "触发指标", options: hdr }, { text: "生效速度", options: hdr }, { text: "缩至 0", options: hdr }, { text: "典型适用场景", options: hdr }],
      [{ text: "HPA v2", options: mkK(0) }, { text: "水平（副本数）", options: mkC(0) }, { text: "CPU/内存、自定义/外部", options: mkC(0) }, { text: "秒–分钟级", options: mkC(0) }, { text: "否（≥1）", options: mkC(0) }, { text: "无状态 Web/API 微服务（默认首选）", options: mkC(0) }],
      [{ text: "VPA / In-Place", options: mkK(1) }, { text: "垂直（规格）", options: mkC(1) }, { text: "历史水位 / OOM 事件", options: mkC(1) }, { text: "秒级（GA 原地）", options: mkC(1) }, { text: "否", options: mkC(1) }, { text: "有状态、单实例单体、规格校准", options: mkC(1) }],
      [{ text: "KEDA", options: mkK(0) }, { text: "水平（事件）", options: mkC(0) }, { text: "Kafka/MQ 积压、外部事件", options: mkC(0) }, { text: "秒–分钟级", options: mkC(0) }, { text: "是 ✓", options: { ...mkC(0), bold: true, color: C.accent, align: "center" } }, { text: "异步消费者、定时/Serverless 任务", options: mkC(0) }],
      [{ text: "Cluster Autoscaler", options: mkK(1) }, { text: "节点池（组）", options: mkC(1) }, { text: "Pending 不可调度 Pod", options: mkC(1) }, { text: "分钟级（云 API）", options: mkC(1) }, { text: "组可缩 0", options: mkC(1) }, { text: "标准化多可用区固定节点组", options: mkC(1) }],
      [{ text: "Karpenter", options: mkK(0) }, { text: "单节点（按需）", options: mkC(0) }, { text: "Pending Pod 精确约束", options: mkC(0) }, { text: "几十秒–1 分钟", options: mkC(0) }, { text: "是 ✓", options: { ...mkC(0), bold: true, color: C.accent, align: "center" } }, { text: "异构算力、波峰波谷剧烈云集群", options: mkC(0) }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.24, w: 8.9, colW: [1.55, 1.25, 1.85, 1.25, 0.78, 2.22],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.52,
    });
    s.addText("KEDA 补充：内置 70+ Scaler，通过 ScaledObject / ScaledJob 将队列积压等外部指标桥接至 HPA，支持 0→N 冷启动扩容。", {
      x: 0.6, y: 4.46, w: 8.8, h: 0.28, fontSize: 10, fontFace: FONT.SANS, color: C.textMid, margin: 0
    });
    calloutBar(s, "决策口诀：无状态用 HPA v2；消息队列用 KEDA；规格不准用 VPA（配合 In-Place 原地 GA）；算力兜底用 CA / Karpenter。", 4.78);
    slideFooter(s, "第 7 章 自动扩缩与资源治理 · Kubernetes v1.38");
  }
};
