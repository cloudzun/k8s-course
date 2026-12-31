// slide-09.js — HTTPS 路由与 TLS 终止工作流
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 9, title: "HTTPS 路由与 TLS 终止工作流" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "HTTPS 路由与 TLS 终止工作流", C.bgWhite, "CKS · TLS");

    // 上方工作流框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.6, y: 1.04, w: 8.8, h: 2.38,
      rectRadius: 0.06, fill: { color: C.bgLight }, line: { color: C.border, width: 1 },
    });
    s.addText("TLS 终止发生在七层 Ingress Controller 边界——解密后再以 HTTP 转发至后端四层 Service", {
      x: 0.82, y: 1.12, w: 8.35, h: 0.24,
      fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });

    archBox(s, 0.8, 1.48, 1.82, 0.96, "外部客户端", "HTTPS + SNI 域名\n校验证书 SAN/CA", "amber");
    arrowRight(s, 2.67, 1.85, 0.34, "TLS", C.primary);
    archBox(s, 3.06, 1.48, 1.96, 0.96, "Traefik (443)", "Ingress Controller\nTLS 终止 + 路由匹配", "blue");
    arrowRight(s, 5.07, 1.85, 0.34, "HTTP", C.cyan);
    archBox(s, 5.46, 1.48, 1.84, 0.96, "Service (ClusterIP)", "四层稳定虚拟 IP\n负载均衡转发", "cyan");
    arrowRight(s, 7.35, 1.85, 0.32, "DNAT", C.accent);
    archBox(s, 7.72, 1.48, 1.48, 0.96, "业务 Pod", "明文 HTTP :80\n无需自管证书", "green");

    // 下方 Secret 挂接 Traefik
    arrowDown(s, 3.93, 2.48, 0.24, "", C.danger);
    s.addShape(SHAPE.ROUND_RECT, {
      x: 2.5, y: 2.75, w: 3.08, h: 0.54,
      rectRadius: 0.06, fill: { color: C.bgDanger }, line: { color: C.danger, width: 1 },
    });
    s.addText("Secret（type: kubernetes.io/tls）\ntls.crt（证书链） + tls.key（私钥热加载）", {
      x: 2.6, y: 2.78, w: 2.88, h: 0.48,
      fontSize: 8.8, fontFace: FONT.MONO, color: C.danger, align: "center", valign: "middle", margin: 0, lineSpacingMultiple: 1.15,
    });

    // 底部 3 张关键细节卡片
    const cards = [
      {
        t: "① Secret 结构与 SNI", c: C.danger,
        d: "须含 tls.crt 与 tls.key。TLS 握手读取客户端 SNI 域名匹配 spec.tls[].hosts；未命中则回退默认自签证书触发校验失败。",
      },
      {
        t: "② SAN 扩展硬要求", c: C.primary,
        d: "OpenSSL 3 / curl 8.x 及 Go 运行时强制校验证书 subjectAltName（SAN），仅填写旧式 CN 会被拒绝！",
      },
      {
        t: "③ 三种 TLS 模式边界", c: C.accent,
        d: "Ingress 原生面向 TLS 终止（HTTPS→HTTP）；如需端到端重加密或 L4 透传，推荐升级 Gateway API 原生 tls.mode。",
      },
    ];
    cards.forEach((it, i) => {
      const x = 0.6 + i * 3.0;
      card(s, x, 3.62, 2.8, 1.48, it.c);
      s.addText(it.t, { x: x + 0.2, y: 3.72, w: 2.46, h: 0.28, fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0 });
      s.addText(it.d, { x: x + 0.2, y: 4.04, w: 2.46, h: 0.96, fontSize: 9.5, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.24 });
    });

    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
