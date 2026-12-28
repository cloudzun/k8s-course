// slide-13.js — 普通 Init vs 传统 Sidecar vs 原生 Sidecar 全维度对比
const { C, FONT, sectionTitle, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 13, title: "Init vs 传统 Sidecar vs 原生 Sidecar" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "普通 Init vs 传统 Sidecar vs 原生 Sidecar", C.bgLight, "GA 对比");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.4, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.4, color: C.textDark, valign: "middle" };
    const celHi = { fill: { color: C.bgAccent }, fontFace: FONT.SANS, fontSize: 10.4, color: "065F46", bold: true, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.5, color: C.primary, bold: true, valign: "middle" });
    const rows = [
      [{ text: "对比维度", options: hdr }, { text: "普通 Init 容器", options: hdr }, { text: "传统 Sidecar (containers[])", options: hdr }, { text: "原生 Sidecar (init + Always)", options: hdr }],
      [{ text: "声明位置", options: mkF(0) }, { text: "spec.initContainers[]", options: celA }, { text: "spec.containers[]", options: celB }, { text: "spec.initContainers[]\nrestartPolicy: Always", options: celHi }],
      [{ text: "启动顺序", options: mkF(1) }, { text: "顺序串行，跑完退出", options: celB }, { text: "与主容器并发无序", options: celA }, { text: "先于主容器启动\n支持 startupProbe 门禁", options: celHi }],
      [{ text: "终止顺序", options: mkF(0) }, { text: "启动期已退出", options: celA }, { text: "与主容器同时 SIGTERM", options: celB }, { text: "严格逆序：主容器先停\n原生 Sidecar 后停", options: celHi }],
      [{ text: "Job 兼容性", options: mkF(1) }, { text: "正常完成", options: celB }, { text: "阻塞 Job 永远不结束！", options: celA }, { text: "主容器退出后自动优雅终止", options: celHi }],
      [{ text: "对后续 Init 可见", options: mkF(0) }, { text: "仅前序 Init", options: celA }, { text: "不可见", options: celB }, { text: "后续 Init 可直接复用代理/日志", options: celHi }],
      [{ text: "典型场景", options: mkF(1) }, { text: "等依赖、预置配置", options: celB }, { text: "仅兼容老集群 (< v1.29)", options: celA }, { text: "Envoy 代理、日志采集、Vault", options: celHi }],
    ];
    s.addTable(rows, {
      x: 0.55, y: 1.18, w: 8.9, colW: [1.55, 2.05, 2.45, 2.85],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.48, fontFace: FONT.SANS,
    });
    calloutBar(s, "选型口诀：“做完就撤”用普通 Init；“长期伴随主容器”的新项目一律优先原生 Sidecar（v1.33 GA，v1.38 默认成熟）！", 4.78);
  }
};
