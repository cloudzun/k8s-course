// slide-09.js — 域 2 工作负载与调度（15%）· 域 3 服务与网络（20%）
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 9, title: "域 2 与域 3 考点" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "域 2 工作负载（15%） · 域 3 服务与网络（20%）", C.bgWhite);
    const mkT = (t, x, c) => s.addText(t, { x, y: 1.04, w: 4.35, h: 0.28, fontSize: 12, fontFace: FONT.SANS, bold: true, color: c, margin: 0 });
    mkT("域 2：工作负载与调度（15%）", 0.55, C.primaryDark);
    mkT("域 3：服务与网络（20%）", 5.1, C.accent);
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.6 };
    const mF = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" });
    const mL = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.MONO, fontSize: 9, color: C.primary, valign: "middle" });
    const rowsL = [
      [{ text: "高频考点 / v1.38 更新", options: hdr }, { text: "章 / 实验", options: hdr }],
      [{ text: "Pod：原生 Sidecar (init+Always)、探针、preStop、Pod 级资源", options: mF(0) }, { text: "Ch4/Lab02", options: mL(0) }],
      [{ text: "控制器：rollout status/undo、STS/DS/Job/CronJob", options: mF(1) }, { text: "Ch5/Lab03", options: mL(1) }],
      [{ text: "调度：亲和/反亲和、污点容忍、topologySpread、PDB", options: mF(2) }, { text: "Ch6/Lab04", options: mL(2) }],
      [{ text: "扩缩：HPA (--cpu=60%)、原地垂直扩缩 (v1.38 GA)", options: mF(3) }, { text: "Ch7/Lab05", options: mL(3) }],
      [{ text: "配置：ConfigMap/Secret 挂载（避 subPath 坑）", options: mF(4) }, { text: "Ch8/Lab06", options: mL(4) }],
    ];
    const rowsR = [
      [{ text: "高频考点 / 新版重点", options: hdr }, { text: "章 / 实验", options: hdr }],
      [{ text: "Service：4 类型、Headless、EndpointSlice 排障", options: mF(0) }, { text: "Ch9/Lab07", options: mL(0) }],
      [{ text: "Gateway API：Gateway/HTTPRoute/ReferenceGrant (3–5题)", options: mF(1) }, { text: "Ch9/Lab07", options: mL(1) }],
      [{ text: "存量 Ingress：ingressClassName/TLS & 平滑迁移", options: mF(2) }, { text: "Ch9/Lab07", options: mL(2) }],
      [{ text: "NetworkPolicy：防 AND/OR 短横线坑、放行 53/UDP+TCP", options: mF(3) }, { text: "Ch9/Lab07", options: mL(3) }],
      [{ text: "CoreDNS & proxy：<svc>.<ns>.svc、nftables/IPVS", options: mF(4) }, { text: "Ch9/Lab07", options: mL(4) }],
    ];
    s.addTable(rowsL, { fontFace: FONT.SANS, x: 0.55, y: 1.38, w: 4.35, colW: [3.35, 1.0], border: { type: "solid", pt: 0.5, color: C.border }, rowH: [0.36, 0.56, 0.56, 0.56, 0.56, 0.56] });
    s.addTable(rowsR, { fontFace: FONT.SANS, x: 5.1, y: 1.38, w: 4.35, colW: [3.35, 1.0], border: { type: "solid", pt: 0.5, color: C.border }, rowH: [0.36, 0.56, 0.56, 0.56, 0.56, 0.56] });
    calloutBar(s, "域 2 + 域 3 合计 35%：重点攻克 Gateway API 路由权重与 NetworkPolicy 出入站规则陷阱。", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
