// slide-40.js — 2.8.1 kubectl 命令体系 + v1.38 新特性
const { C, FONT, sectionTitle, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 40, title: "kubectl 命令体系" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "kubectl 命令体系与 v1.38 演进", C.bgWhite, "K8s v1.38");
    s.addText("统一格式：kubectl <动词> <资源类型> [名称] [选项]", {
      x: 0.6, y: 1.05, w: 8.8, h: 0.32,
      fontSize: 13.5, fontFace: FONT.MONO, bold: true, color: C.primary, margin: 0
    });
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.5 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 11, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 11, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 11, color: C.primary, bold: true, valign: "middle" });
    const rows = [
      [{ text: "高频动词", options: hdr }, { text: "核心作用与生产用法", options: hdr }],
      [{ text: "get", options: mkF(0) }, { text: "查看资源列表（-o wide 节点/IP，-o yaml 看 spec/status）", options: celA }],
      [{ text: "describe", options: mkF(1) }, { text: "查看对象详细配置与底部 Events 事件（排障第一命令）", options: celB }],
      [{ text: "apply", options: mkF(0) }, { text: "声明式创建/增量更新（幂等）——生产发布标准", options: celA }],
      [{ text: "create / run / expose", options: mkF(1) }, { text: "命令式创建，常配 --dry-run=client -o yaml 生成模板", options: celB }],
      [{ text: "explain / logs / exec", options: mkF(0) }, { text: "离线查字段文档 / 看日志 / 进容器（须用 -- 分隔命令）", options: celA }],
      [{ text: "scale / config", options: mkF(1) }, { text: "手动扩缩容 / 管理 kubeconfig 多集群上下文", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.6, y: 1.44, w: 8.8, colW: [2.5, 6.3],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.42,
    });
    calloutBar(s, "K8s v1.38 新特性（GA）：新增 ~/.kube/kuberc 个人偏好配置，且 exec/logs/port-forward 流式操作全面转正 WebSockets。", 4.86);
  }
};
