// slide-20.js — 现代 CNCF 项目全景（表格升级至 v1.38 生态）
const { C, FONT, sectionTitle, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 20, title: "现代 CNCF 项目全景" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "现代 CNCF 项目全景（课程技术栈）", C.bgWhite, "2026 生态");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.5 };
    const celA = { fill: { color: C.bgLight }, fontFace: FONT.SANS, fontSize: 10.8, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.8, color: C.textDark, valign: "middle" };
    const mkFirst = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgLight }, fontFace: FONT.SANS, fontSize: 10.8, color: C.primary, bold: true, valign: "middle" });
    const rows = [
      [{ text: "生态分层", options: hdr }, { text: "代表项目（现代基线）", options: hdr }, { text: "本课程对应章节", options: hdr }],
      [{ text: "编排核心", options: mkFirst(0) }, { text: "Kubernetes v1.38（声明式 API / 控制循环）", options: celA }, { text: "全书主线", options: celA }],
      [{ text: "容器运行时 (CRI)", options: mkFirst(1) }, { text: "containerd 2.4 · CRI-O · Kata Containers", options: celB }, { text: "第 1、3 章（实验 01/03）", options: celB }],
      [{ text: "网络与网关", options: mkFirst(0) }, { text: "Calico v3.32+ · Cilium · Envoy Gateway（Gateway API）", options: celA }, { text: "第 3、10 章（实验 10）", options: celA }],
      [{ text: "存储与卷 (CSI)", options: mkFirst(1) }, { text: "Rook / Ceph · Longhorn · local-path", options: celB }, { text: "第 11 章（实验 11）", options: celB }],
      [{ text: "包管理与 GitOps", options: mkFirst(0) }, { text: "Helm · Kustomize · Argo CD · Flux", options: celA }, { text: "第 21–22 章（实验 21/22）", options: celA }],
      [{ text: "可观测性", options: mkFirst(1) }, { text: "Prometheus · OpenTelemetry · Grafana · Loki", options: celB }, { text: "第 19 章（实验 07/19）", options: celB }],
      [{ text: "服务网格", options: mkFirst(0) }, { text: "Istio · Linkerd · Envoy", options: celA }, { text: "进阶方向（按需拓展）", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.6, y: 1.15, w: 8.8, colW: [2.0, 4.45, 2.35],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.43,
    });
    calloutBar(s, "关键演进：随着 ingress-nginx 于 2026-03 归档退役（EOL），课程七层入口全面升级为 Gateway API（Envoy Gateway v1.10）。", 4.78);
  }
};
