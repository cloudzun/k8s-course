// slide-04.js — 主流 CNI 插件选型对比
const { C, FONT, sectionTitle, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 4, title: "主流 CNI 插件选型对比" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "主流 CNI 插件选型对比", C.bgLight, "Calico · Cilium");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.6 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.primaryDark, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "CNI 插件", options: hdr }, { text: "底层数据面", options: hdr }, { text: "NetworkPolicy", options: hdr }, { text: "性能与扩展能力", options: hdr }, { text: "典型适用场景", options: hdr }],
      [{ text: "Calico\n(v3.32.4 本课程)", options: mkF(0) }, { text: "BGP 三层路由 / IPIP\nVXLAN / 可选 eBPF", options: celA }, { text: "原生完整支持\n（含全局策略）", options: { ...celA, color: C.accent, bold: true, align: "center" } }, { text: "性能优异、文档成熟\n排障直观", options: celA }, { text: "生产通用首选\n（自建 / 混合云）", options: celA }],
      [{ text: "Cilium", options: mkF(1) }, { text: "纯 eBPF\n内核态编程", options: celB }, { text: "L3/L4 + L7\n应用层策略", options: { ...celB, color: C.primary, bold: true, align: "center" } }, { text: "极高性能、可替代 kube-proxy\n内置 Hubble 与 Gateway API", options: celB }, { text: "大规模集群、高安全\n零信任与可观测融合", options: celB }],
      [{ text: "Flannel", options: mkF(0) }, { text: "VXLAN 叠加网络", options: celA }, { text: "不支持", options: { ...celA, color: C.danger, bold: true, align: "center" } }, { text: "架构极简、开箱即用\n功能相对单一", options: celA }, { text: "个人学习\n轻量测试集群", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 0.6, y: 1.08, w: 8.8, colW: [1.65, 1.8, 1.35, 2.15, 1.85],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.64,
    });

    card(s, 0.6, 3.82, 8.8, 0.84, C.primary);
    s.addText("为何本课程选择 Calico v3.32.4？", {
      x: 0.85, y: 3.9, w: 8.3, h: 0.24,
      fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    s.addText("① 原生支持标准 NetworkPolicy，直接支撑 CKA / CKS 与生产隔离教学；  ② BGP / VXLAN 路径清晰，可用 ip route 与 tcpdump 直观验证；  ③ 社区生态稳定、镜像同步便捷。", {
      x: 0.85, y: 4.16, w: 8.3, h: 0.42,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.25,
    });

    calloutBar(s, "选型口诀：轻量测试选 Flannel；通用生产与稳健运维选 Calico；超大规模极致性能或 eBPF L7 观测选 Cilium。", 4.78);
    slideFooter(s, "第 9 章 集群内部网络、Service 与 CoreDNS · v4.0 (K8s v1.38)");
  },
};
