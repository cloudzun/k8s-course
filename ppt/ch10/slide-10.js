// slide-10.js — 多路径 + TLS 标准 Ingress 示例与迁移四步法
const { C, FONT, sectionTitle, codeBlock, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 10, title: "标准 Ingress 示例与迁移四步法" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "标准 Ingress 示例与迁移四步法", C.bgLight, "Traefik · 迁移");

    codeBlock(s, 0.6, 1.06, 4.7, 3.58, [
      "apiVersion: networking.k8s.io/v1",
      "kind: Ingress",
      "metadata: { name: demo-ingress }",
      "spec:",
      "  ingressClassName: traefik  # 非已退役 nginx",
      "  tls:",
      "  - hosts: [ingress.example.com]",
      "    secretName: ingress-tls  # tls.crt + tls.key",
      "  rules:",
      "  - host: ingress.example.com",
      "    http:",
      "      paths:",
      "      - path: /healthz",
      "        pathType: Exact      # 仅命中 /healthz",
      "        backend:",
      "          service: { name: api-v1, port: { number: 80 } }",
      "      - path: /v1",
      "        pathType: Prefix     # 命中 /v1/orders，不命中 /v10",
      "        backend:",
      "          service: { name: api-v1, port: { number: 80 } }",
      "      - path: /",
      "        pathType: Prefix     # 兜底路径",
      "        backend:",
      "          service: { name: web-default, port: { number: 80 } }",
    ].join("\n"), 7.75);

    card(s, 5.52, 1.06, 3.88, 1.66, C.primary);
    s.addText("考场速写 & TLS 校验三板斧", { x: 5.75, y: 1.16, w: 3.45, h: 0.28, fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    s.addText(
      "• 速写骨架：kubectl create ingress demo --class=traefik --rule=\"host/v1=api-v1:80,tls=ingress-tls\" --dry-run=client -o yaml\n" +
      "• 严格验证：curl --cacert <cert> --resolve \"<host>:443:<ip>\"（去除 -k 测真实 SAN 信任链）\n" +
      "• 核对证书：openssl s_client 检查 Subject / Issuer",
      {
        x: 5.75, y: 1.48, w: 3.45, h: 1.14,
        fontSize: 9.2, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.25,
      }
    );

    card(s, 5.52, 2.88, 3.88, 1.76, C.accent);
    s.addText("从 ingress-nginx 迁移至 Gateway API 四步法", { x: 5.75, y: 2.98, w: 3.45, h: 0.28, fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0 });
    s.addText(
      "① 清点存量 Ingress 与 nginx.ingress.kubernetes.io/* 注解\n" +
      "② 并行部署 Envoy Gateway 与 Gateway 实例（零停机）\n" +
      "③ 运行官方 ingress2gateway 生成 HTTPRoute 草案并核对\n" +
      "④ 灰度切流观察 24–72 小时无报错后下线旧控制器",
      {
        x: 5.75, y: 3.3, w: 3.45, h: 1.24,
        fontSize: 9.4, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.3,
      }
    );

    warnBar(s, "安全分工：七层入口管域名路径路由与 TLS 终止；四层 Service 管稳定 VIP 与负载均衡；私钥 tls.key 受 RBAC 严格保护。", 4.78);
    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
