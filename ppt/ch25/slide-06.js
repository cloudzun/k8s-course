// slide-06.js — Gateway API 高频考点页（3–5 题速记骨架与 Status.Conditions 排障）
const { C, FONT, sectionTitle, archBox, arrowRight, codeBlock, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 6, title: "Gateway API 高频考点" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Gateway API 高频考点（3–5 题必拿分）", C.bgLight, "新版核心");

    // 顶部角色流转图
    archBox(s, 0.55, 1.12, 2.0, 0.92, "GatewayClass", "集群级 · 选控制器\n如 Envoy Gateway", "slate");
    arrowRight(s, 2.6, 1.48, 0.3, "", C.primary);
    archBox(s, 2.95, 1.12, 2.0, 0.92, "Gateway", "监听 80/443 · TLS\nallowedRoutes 边界", "blue");
    arrowRight(s, 5.0, 1.48, 0.3, "", C.accent);
    archBox(s, 5.35, 1.12, 2.0, 0.92, "HTTPRoute", "Host/Path/Header\nweights 金丝雀分流", "green");
    arrowRight(s, 7.4, 1.48, 0.3, "", C.accentWarm);
    archBox(s, 7.75, 1.12, 1.7, 0.92, "ReferenceGrant", "跨 ns 授权必配\n否则报 RefNotPermitted", "amber");

    // 左侧：速写 YAML 骨架
    codeBlock(s, 0.55, 2.22, 4.95, 2.42,
      "apiVersion: gateway.networking.k8s.io/v1\n" +
      "kind: HTTPRoute\n" +
      "metadata: { name: web-route, namespace: app }\n" +
      "spec:\n" +
      "  parentRefs: [{ name: web-gw, namespace: gw-ns }]\n" +
      "  hostnames: [\"web.example.com\"]\n" +
      "  rules:\n" +
      "    - matches: [{ path: { type: PathPrefix, value: / } }]\n" +
      "      backendRefs:\n" +
      "        - { name: web-svc, port: 80, weight: 90 }\n" +
      "        - { name: web-v2,  port: 80, weight: 10 }",
      9.4);

    // 右侧：Status.Conditions 排障速查
    card(s, 5.7, 2.22, 3.75, 2.42, C.danger);
    s.addText("Status.Conditions 排障速查", {
      x: 5.95, y: 2.31, w: 3.3, h: 0.28,
      fontSize: 11.6, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0,
    });
    s.addText(
      "必查命令：\nkubectl describe gateway/httproute <name>\n\n" +
      "① Accepted=False\n" +
      "   → 查 parentRefs 名字/ns、监听器端口、\n     Gateway allowedRoutes 命名空间限制\n\n" +
      "② ResolvedRefs=False\n" +
      "   → 查 backendRefs Service 名/端口、\n     跨 ns TLS Secret 或 Service 是否缺\n     ReferenceGrant\n\n" +
      "③ 存量迁移：ingress-nginx 2026-03 EOL",
      { x: 5.95, y: 2.6, w: 3.32, h: 1.96, fontSize: 9.2, fontFace: FONT.SANS, color: C.textDark, lineSpacingMultiple: 1.18, margin: 0 }
    );

    warnBar(s, "白名单提示：考场可直接打开 gateway-api.sigs.k8s.io 复制标准 HTTPRoute 与 ReferenceGrant 模板！", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
