// slide-07.js — kube-proxy 三种内核后端演进
const { C, FONT, sectionTitle, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "compare", index: 7, title: "kube-proxy 三种内核后端演进" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "kube-proxy 三种内核后端演进", C.bgLight, "v1.38 全景");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.6 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 10.2, color: C.primaryDark, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "模式", options: hdr }, { text: "底层数据结构", options: hdr }, { text: "查表复杂度", options: hdr }, { text: "调度算法", options: hdr }, { text: "演进状态与适用场景", options: hdr }],
      [{ text: "iptables", options: mkF(0) }, { text: "顺序规则链表", options: celA }, { text: "O(n)", options: { ...celA, fontFace: FONT.MONO, align: "center", bold: true } }, { text: "概率随机分发", options: celA }, { text: "经典默认，小规模集群（<1,000 Service）够用", options: celA }],
      [{ text: "IPVS", options: mkF(1) }, { text: "内核 LVS 哈希表", options: celB }, { text: "O(1)", options: { ...celB, fontFace: FONT.MONO, align: "center", bold: true } }, { text: "支持 rr / lc / sh 等", options: celB }, { text: "大规模成熟方案（上游计划在 v1.40 移除）", options: { ...celB, color: C.accentWarm } }],
      [{ text: "nftables\n(v1.33+ GA)", options: mkF(0) }, { text: "新一代 Linux\n内核规则引擎", options: celA }, { text: "近似 O(1)", options: { ...celA, fontFace: FONT.MONO, align: "center", bold: true, color: C.accent } }, { text: "高效集合映射\n无全量重写开销", options: celA }, { text: "官方推荐新一代默认方向，全面接替前两者", options: { ...celA, color: C.accent, bold: true } }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 0.6, y: 1.12, w: 8.8, colW: [1.35, 1.65, 1.15, 1.65, 3.0],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.62,
    });

    card(s, 0.6, 3.74, 4.25, 0.88, C.primary);
    s.addText("为何 nftables 正在接棒？", { x: 0.82, y: 3.82, w: 3.85, h: 0.25, fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    s.addText("兼具规则增量更新与高性能查找，同时规避 IPVS 长期弃用风险，成为 K8s v1.33+ GA 演进主线。", {
      x: 0.82, y: 4.1, w: 3.85, h: 0.44, fontSize: 9.7, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.2,
    });

    card(s, 5.15, 3.74, 4.25, 0.88, C.cyan);
    s.addText("第四条路：Cilium 无 kube-proxy", { x: 5.37, y: 3.82, w: 3.85, h: 0.25, fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.cyan, margin: 0 });
    s.addText("若 CNI 已采用 Cilium，可开启 kube-proxy replacement 由纯 eBPF 接管 Service 转发，进一步缩短内核路径。", {
      x: 5.37, y: 4.1, w: 3.85, h: 0.44, fontSize: 9.7, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.2,
    });

    calloutBar(s, "决策逻辑：中小集群沿用默认或切换 nftables；新建大规模生产优先 nftables；已用 Cilium 可直接用 eBPF 接管。", 4.78);
    slideFooter(s, "第 9 章 集群内部网络、Service 与 CoreDNS · v4.0 (K8s v1.38)");
  },
};
