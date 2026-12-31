// slide-03.js — 网络全景：四层平面与三条公理
const { C, FONT, sectionTitle, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 3, title: "网络全景：四层平面与三条公理" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "网络全景：四层平面与三条公理", C.bgWhite, "网络基石");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.6, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.6, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.6, color: C.primaryDark, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "网络平面", options: hdr }, { text: "规划网段", options: hdr }, { text: "职责与特征", options: hdr }],
      [{ text: "① 节点网络（物理/内网）", options: mkF(0) }, { text: "192.168.0.0/24", options: { ...celA, fontFace: FONT.MONO, align: "center" } }, { text: "宿主机真实网卡 IP，节点之间直接互通", options: celA }],
      [{ text: "② Pod 网络（虚拟扁平）", options: mkF(1) }, { text: "10.244.0.0/16", options: { ...celB, fontFace: FONT.MONO, align: "center" } }, { text: "每个 Pod 独占一个 IP（由 CNI 插件分配）", options: celB }],
      [{ text: "③ Service 网络（虚拟）", options: mkF(0) }, { text: "10.96.0.0/12", options: { ...celA, fontFace: FONT.MONO, align: "center" } }, { text: "Service 固定虚拟 IP（ClusterIP，仅在内核规则中）", options: celA }],
      [{ text: "④ 集群外访问（南北向）", options: mkF(1) }, { text: "域名 / LB / NodePort", options: { ...celB, fontFace: FONT.MONO, align: "center" } }, { text: "经 Gateway API 或 NodePort 进入（详见第 10 章）", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 0.6, y: 1.08, w: 8.8, colW: [2.5, 2.25, 4.05],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.48,
    });

    s.addText("Kubernetes Pod 网络三条基本公理（由 CNI 插件落地，缺失则节点 NotReady）：", {
      x: 0.6, y: 3.66, w: 8.8, h: 0.28,
      fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    const axioms = [
      { t: "公理 1：独立 IP", d: "所有 Pod 拥有独立 IP，归属于 pause 沙箱网络命名空间", c: C.primary },
      { t: "公理 2：无 NAT 互通", d: "无论是否在同一节点，所有 Pod 无需 NAT 即可直接互通", c: C.accent },
      { t: "公理 3：IP 视图一致", d: "节点与 Pod 直接通信；Pod 自见 IP 与他机所见完全一致", c: C.cyan },
    ];
    axioms.forEach((ax, i) => {
      const x = 0.6 + i * 3.0;
      card(s, x, 3.98, 2.8, 0.9, ax.c);
      s.addText(ax.t, { x: x + 0.2, y: 4.04, w: 2.48, h: 0.26, fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0 });
      s.addText(ax.d, { x: x + 0.2, y: 4.32, w: 2.48, h: 0.5, fontSize: 9.4, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.18 });
    });

    s.addText("双栈说明：原生支持 IPv4 / IPv6 Dual-Stack，Service 可通过 ipFamilyPolicy（PreferDualStack / RequireDualStack）控制协议栈暴露。", {
      x: 0.6, y: 4.98, w: 8.8, h: 0.28,
      fontSize: 9.4, fontFace: FONT.SANS, color: C.textMid, margin: 0, valign: "middle",
    });
    slideFooter(s, "第 9 章 集群内部网络、Service 与 CoreDNS · v4.0 (K8s v1.38)");
  },
};
