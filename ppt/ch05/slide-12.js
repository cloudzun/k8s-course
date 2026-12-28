// slide-12.js — Gateway API（HTTPRoute）金丝雀与蓝绿发布流量拓扑
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, codeBlock, calloutBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 12, title: "Gateway API 金丝雀与蓝绿发布" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "Gateway API 原生金丝雀与蓝绿切流", C.bgLight, "HTTPRoute");

    // 左侧：流量拓扑（archBox + 矢量箭头）
    pillTag(s, 0.55, 1.08, 3.0, "零注解 · 跨控制器可移植", C.bgBlue, C.primary);
    archBox(s, 0.55, 1.5, 1.45, 0.9, "外部请求", "api.example.com\nHTTPS / 443", "amber");
    arrowRight(s, 2.04, 1.84, 0.28, "", C.primary);

    archBox(s, 2.36, 1.5, 2.35, 0.9, "Envoy Gateway", "Gateway API 实现\n匹配 HTTPRoute", "blue");
    arrowDown(s, 2.86, 2.46, 0.34, "90% 流量", C.accent);
    arrowDown(s, 4.18, 2.46, 0.34, "10% / Header", C.cyan);

    archBox(s, 0.55, 2.88, 2.05, 1.0, "Service: order-v1", "Deployment: order-v1\n稳定生产版本（3 副本）", "green");
    archBox(s, 2.75, 2.88, 2.05, 1.0, "Service: order-v2", "Deployment: order-v2\n金丝雀新版本（1 副本）", "cyan");

    s.addText("• 蓝绿切流：将 weight 从 100/0 瞬时改为 0/100\n• 灰度验证：按 X-Canary: true 定向导流 100% 进 v2\n• 可移植：同一套 HTTPRoute 兼容 Envoy / Cilium / NGINX GW", {
      x: 0.55, y: 4.02, w: 4.35, h: 0.66,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.3, margin: 0,
    });

    // 右侧：HTTPRoute YAML 示例
    pillTag(s, 5.1, 1.08, 3.1, "HTTPRoute 90%/10% 权重示例", C.bgAccent, C.accent);
    codeBlock(s, 5.1, 1.5, 4.35, 3.08,
`apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: order-route
spec:
  parentRefs:
  - name: demo-gateway
  rules:
  - backendRefs:
    - name: order-v1-svc
      port: 80
      weight: 90     # 稳定版本承接 90%
    - name: order-v2-svc
      port: 80
      weight: 10     # 金丝雀承接 10%
  # 无需任何 nginx.ingress.* 非标注解！`, 9.8);

    calloutBar(s, "衔接第 9 章：完整 GatewayClass → Gateway → HTTPRoute 三层解耦与 TLS 实验见实验 07（Envoy Gateway v1.10）。", 4.78);
  }
};
