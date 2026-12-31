// slide-16.js — 本章小结、实验 10 与认证考点
const { C, FONT, sectionTitle, numBadge, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 16, title: "本章小结与实验 10 指引" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结与实验 10 指引", C.bgWhite, "5 个 Lab");

    const items = [
      "Gateway API 现代主线：ingress-nginx 已于 2026-03 归档 EOL；Envoy Gateway 三层角色分离原生支持 URLRewrite、权重分流与 TLS 终止。",
      "Traefik 承载 Ingress TLS：CKAD / CKS 仍实考标准 Ingress，掌握 ingressClassName、pathType（Exact/Prefix）、SAN 证书与 ingress2gateway 迁移。",
      "NetworkPolicy 与 IMDS 阻断：默认全通、选中即白名单，严盯短横线 AND/OR 与 DNS 53 放行；云上叠加 ipBlock.except: [169.254.169.254/32] 防 SSRF。",
    ];
    items.forEach((g, i) => {
      const y = 1.04 + i * 0.6;
      numBadge(s, 0.65, y + 0.05, i + 1);
      s.addText(g, {
        x: 1.24, y, w: 8.16, h: 0.5,
        fontSize: 10.6, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.2,
      });
    });

    s.addText("配套实验 10：南北向流量（Gateway API & Ingress TLS）与微隔离（2 必做 / 3 推荐）", {
      x: 0.6, y: 2.94, w: 8.8, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    const labs = [
      { n: "Lab 1 必做", t: "Envoy Gateway\n路由 / 权重 / TLS", c: C.primary },
      { n: "Lab 2 必做", t: "NetworkPolicy\n入站白名单隔离", c: C.primary },
      { n: "Lab 3 推荐", t: "Egress 隔离与\nDNS 53 放行踩坑", c: C.accent },
      { n: "Lab 4 推荐", t: "Traefik Ingress\n多路径 + TLS 终止", c: C.accent },
      { n: "Lab 5 推荐", t: "Egress 阻断 IMDS\n169.254.169.254", c: C.accentWarm },
    ];
    labs.forEach((l, i) => {
      const x = 0.6 + i * 1.79;
      card(s, x, 3.24, 1.66, 0.88, l.c);
      s.addText(l.n, { x: x + 0.14, y: 3.32, w: 1.44, h: 0.22, fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: l.c, margin: 0 });
      s.addText(l.t, { x: x + 0.14, y: 3.56, w: 1.44, h: 0.48, fontSize: 8.6, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.18 });
    });

    s.addText("衔接下一章：第 11 章《持久化存储与 CSI》将深入 Volume / PV / PVC / StorageClass，解决有状态应用的数据落盘与动态供应。", {
      x: 0.6, y: 4.26, w: 8.8, h: 0.34,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0,
    });

    calloutBar(s, "三证考点：CKA 域 3（Gateway API / NP）· CKAD 域 5（Ingress / NP）· CKS（TLS Secret SAN / 禁 EOL nginx / IMDS 阻断）。", 4.78);
    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
