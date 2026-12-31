// slide-05.js — Gateway + TLS + 金丝雀权重分流实战
const { C, FONT, sectionTitle, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 5, title: "Gateway + TLS + 金丝雀权重分流实战" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Gateway + TLS + 金丝雀权重分流", C.bgLight, "v1 标准清单");

    s.addText("左：GatewayClass 与 Gateway（平台运维管理入口与证书）", {
      x: 0.6, y: 1.0, w: 4.3, h: 0.24,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    codeBlock(s, 0.6, 1.26, 4.3, 3.38, [
      "apiVersion: gateway.networking.k8s.io/v1",
      "kind: GatewayClass",
      "metadata: { name: eg }",
      "spec:",
      "  controllerName: gateway.envoyproxy.io/",
      "    gatewayclass-controller",
      "---",
      "apiVersion: gateway.networking.k8s.io/v1",
      "kind: Gateway",
      "metadata: { name: prod-gateway }",
      "spec:",
      "  gatewayClassName: eg",
      "  listeners:",
      "  - name: http",
      "    protocol: HTTP",
      "    port: 80",
      "    allowedRoutes: { namespaces: { from: Same } }",
      "  - name: https",
      "    protocol: HTTPS",
      "    port: 443",
      "    hostname: \"shop.example.com\"",
      "    tls:",
      "      mode: Terminate",
      "      certificateRefs: [{ kind: Secret, name: shop-tls }]",
    ].join("\n"), 7.7);

    s.addText("右：HTTPRoute（应用开发定义 Header 与 90/10 权重）", {
      x: 5.1, y: 1.0, w: 4.3, h: 0.24,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0,
    });
    codeBlock(s, 5.1, 1.26, 4.3, 3.38, [
      "apiVersion: gateway.networking.k8s.io/v1",
      "kind: HTTPRoute",
      "metadata: { name: shop-route }",
      "spec:",
      "  parentRefs: [{ name: prod-gateway }]",
      "  hostnames: [\"shop.example.com\"]",
      "  rules:",
      "  - matches:",
      "    - path: { type: PathPrefix, value: /api }",
      "      headers:",
      "      - { name: X-Env, value: canary }",
      "    backendRefs:",
      "    - { name: shop-v2-svc, port: 80 }",
      "  - matches:",
      "    - path: { type: PathPrefix, value: / }",
      "    backendRefs:",
      "    - { name: shop-v1-svc, port: 80, weight: 90 }",
      "    - { name: shop-v2-svc, port: 80, weight: 10 }",
      "",
      "# 排障提示：ResolvedRefs=False 常见于",
      "# 后端 Service 拼错或跨 ns 缺 ReferenceGrant",
    ].join("\n"), 7.7);

    calloutBar(s, "无厂商注解：Header 灰度匹配、URLRewrite 与 90/10 权重分流全部是 Gateway API v1 原生字段，跨实现 100% 可移植。", 4.78);
    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
