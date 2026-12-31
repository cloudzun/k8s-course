// slide-06.js — 七层入口控制器双轨选型指南
const { C, FONT, sectionTitle, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 6, title: "七层入口控制器双轨选型指南" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "七层入口控制器双轨选型指南", C.bgWhite, "Envoy · Traefik");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.3, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.3, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.6, color: C.primaryDark, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "控制器实现", options: hdr }, { text: "数据面引擎", options: hdr }, { text: "核心特点", options: hdr }, { text: "适用场景", options: hdr }],
      [{ text: "Envoy Gateway\n(v1.10 · 本课程)", options: mkF(0) }, { text: "Envoy Proxy", options: celA }, { text: "CNCF 官方子项目，Gateway API 一等公民，支持金丝雀 / 限流 / OIDC", options: celA }, { text: "新建集群与替换 ingress-nginx 的首选", options: { ...celA, color: C.accent, bold: true } }],
      [{ text: "NGINX Gateway\nFabric", options: mkF(1) }, { text: "NGINX\n(F5 维护)", options: celB }, { text: "沿用 NGINX 运维心智（与已退役社区 ingress-nginx 是不同项目）", options: celB }, { text: "强依赖 NGINX 生态团队平滑迁移", options: celB }],
      [{ text: "Cilium\nGateway API", options: mkF(0) }, { text: "eBPF +\n内置 Envoy", options: celA }, { text: "若已使用 Cilium CNI，无需再部署独立控制器即可一体化启用", options: celA }, { text: "已采用 Cilium 的云原生平台", options: celA }],
      [{ text: "Traefik\n(v3.8 · 本课程)", options: mkF(1) }, { text: "Traefik Proxy", options: celB }, { text: "积极维护、部署轻量，同时原生支持 v1 Ingress 与 Gateway API", options: celB }, { text: "替代 ingress-nginx 承载 Ingress + TLS 实操", options: { ...celB, color: C.primary, bold: true } }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 0.6, y: 1.04, w: 8.8, colW: [1.65, 1.25, 3.45, 2.45],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.54,
    });

    card(s, 0.6, 3.82, 4.25, 0.86, C.accent);
    s.addText("主线：Envoy Gateway（Gateway API）", { x: 0.82, y: 3.9, w: 3.85, h: 0.24, fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0 });
    s.addText("CNCF 中立、完整通过 v1 一致性测试，裸机 3 节点部署轻量，直接承接生产与 CKA 主线教学。", {
      x: 0.82, y: 4.16, w: 3.85, h: 0.44, fontSize: 9.4, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.18,
    });

    card(s, 5.15, 3.82, 4.25, 0.86, C.primary);
    s.addText("辅线：Traefik（Ingress + TLS 实操）", { x: 5.37, y: 3.9, w: 3.85, h: 0.24, fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    s.addText("CKAD（20%）与 CKS（15%）仍实考标准 Ingress；用积极维护的 Traefik 既守安全基线又覆盖三证。", {
      x: 5.37, y: 4.16, w: 3.85, h: 0.44, fontSize: 9.4, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.18,
    });

    warnBar(s, "安全红线：社区 kubernetes/ingress-nginx 已于 2026-03-24 归档退役（EOL），严禁在生产环境继续新装！", 4.78);
    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
