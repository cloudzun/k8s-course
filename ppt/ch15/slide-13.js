// slide-13.js — 东西向通信加密：WireGuard / Istio mTLS / Cilium（calloutBar #3）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 13, title: "Pod-to-Pod 东西向通信加密" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "东西向加密：WireGuard · Istio mTLS · Cilium", C.bgWhite, "零信任加密");

    // 左框：L3/L4 节点间加密
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.06, w: 4.32, h: 1.44,
      rectRadius: 0.06, fill: { color: "EFF6FF" }, line: { color: C.primary, width: 1.1 },
    });
    s.addText("L3/L4 节点间加密（WireGuard / Cilium）", {
      x: 0.7, y: 1.12, w: 4.02, h: 0.24,
      fontSize: 9.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0, align: "center",
    });
    archBox(s, 0.7, 1.44, 1.08, 0.88, "Pod A", "明文 veth", "amber");
    arrowRight(s, 1.82, 1.77, 0.22, "", C.primary);
    archBox(s, 2.08, 1.44, 1.24, 0.88, "WG 加密隧道", "UDP 51820\n跨节点内核态", "blue");
    arrowRight(s, 3.36, 1.77, 0.22, "", C.primary);
    archBox(s, 3.62, 1.44, 1.08, 0.88, "Pod B", "同节点明文", "amber");

    // 右框：L7 端到端 mTLS
    s.addShape(SHAPE.ROUND_RECT, {
      x: 5.13, y: 1.06, w: 4.32, h: 1.44,
      rectRadius: 0.06, fill: { color: "ECFDF5" }, line: { color: C.accent, width: 1.1 },
    });
    s.addText("L7 端到端 mTLS（Istio STRICT）", {
      x: 5.28, y: 1.12, w: 4.02, h: 0.24,
      fontSize: 9.6, fontFace: FONT.SANS, bold: true, color: "065F46", margin: 0, align: "center",
    });
    archBox(s, 5.28, 1.44, 1.08, 0.88, "Sidecar A", "SPIFFE 证书 A", "green");
    arrowRight(s, 6.4, 1.77, 0.22, "", C.accent);
    archBox(s, 6.66, 1.44, 1.24, 0.88, "全程 mTLS", "跨/同节点加密\n强双向身份", "cyan");
    arrowRight(s, 7.94, 1.77, 0.22, "", C.accent);
    archBox(s, 8.2, 1.44, 1.08, 0.88, "Sidecar B", "SPIFFE 证书 B", "green");

    // 下方对比表
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.4 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "对比维度", options: hdr }, { text: "Calico WireGuard（实操）", options: hdr }, { text: "Istio STRICT mTLS（实操）", options: hdr }, { text: "Cilium 透明加密（对照）", options: hdr }],
      [{ text: "加密层次", options: mkF(0) }, { text: "L3/L4 节点间 IP 包", options: celA }, { text: "端到端工作负载 mTLS", options: celB }, { text: "L3/L4（WG 或 IPsec）", options: celA }],
      [{ text: "同节点加密", options: mkF(1) }, { text: "否（本地 veth 明文）", options: celB }, { text: "是（拒绝一切明文入站）", options: celA }, { text: "否（node-to-node）", options: celB }],
      [{ text: "工作负载身份", options: mkF(0) }, { text: "无（无 SPIFFE）", options: celA }, { text: "有（SA 签发 SPIFFE ID）", options: celB }, { text: "需扩展 Mutual Auth", options: celA }],
      [{ text: "开销 / 侵入性", options: mkF(1) }, { text: "极低 / 仅 patch 开启", options: celB }, { text: "中（Sidecar）/ 按 ns 注入", options: celA }, { text: "极低 / 需替换 CNI 底座", options: celB }],
      [{ text: "课程定位", options: mkF(0) }, { text: "保留 Calico 基线低成本加密", options: celA }, { text: "CKS 零信任核心重点", options: celB }, { text: "新建 eBPF 集群替代参考", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 2.66, w: 8.9, colW: [1.3, 2.5, 2.6, 2.5],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.34,
    });

    // 金句条 calloutBar #3
    calloutBar(s, "一句话决策：零改造防跨节点抓包选 Calico WireGuard；需强身份、同节点也加密或 L7 鉴权，选 Istio PeerAuthentication: STRICT。", 4.8);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
