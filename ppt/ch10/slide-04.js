// slide-04.js — Gateway API 三层角色分离架构
const { C, FONT, sectionTitle, archBox, arrowRight, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 4, title: "Gateway API 三层角色分离架构" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Gateway API 三层角色分离架构", C.bgWhite, "CKA 必考");

    archBox(s, 0.6, 1.16, 2.45, 1.4, "① GatewayClass", "基础设施团队（集群级）\n声明底层控制器实现\n如 envoy-gateway", "slate");
    arrowRight(s, 3.12, 1.75, 0.44, "实例化", C.primary);
    archBox(s, 3.63, 1.16, 2.6, 1.4, "② Gateway", "平台运维团队（入口治理）\n监听 80/443 · TLS Secret\n控制允许挂载的 Namespace", "blue");
    arrowRight(s, 6.3, 1.75, 0.44, "parentRefs", C.accent);
    archBox(s, 6.81, 1.16, 2.59, 1.4, "③ HTTPRoute", "应用开发团队（业务路由）\nHost / Path / Header 匹配\n原生 90% / 10% 权重分流", "green");

    card(s, 0.6, 2.84, 4.25, 1.76, C.danger);
    s.addText("为何加速告别传统 Ingress + ingress-nginx？", {
      x: 0.85, y: 2.94, w: 3.8, h: 0.3,
      fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0,
    });
    s.addText(
      "• 社区退役：2026-03-24 正式归档 EOL，停止全部安全补丁（曾爆出 CVE-2025-1974 高危漏洞）\n" +
      "• 注解地狱：超时、重写、限流、金丝雀全靠私有 Annotation，跨控制器零可移植性\n" +
      "• 职责耦合：运维证书端口与开发路由混在同一份 YAML",
      {
        x: 0.85, y: 3.28, w: 3.8, h: 1.24,
        fontSize: 9.7, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.28,
      }
    );

    card(s, 5.15, 2.84, 4.25, 1.76, C.primary);
    s.addText("Gateway API 核心优势与类比记忆", {
      x: 5.4, y: 2.94, w: 3.8, h: 0.3,
      fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    s.addText(
      "• GatewayClass 类比 StorageClass：声明由谁实现\n" +
      "• Gateway 类比入口大门：平台运维集中管控 TLS 与端口\n" +
      "• HTTPRoute 独立规则：开发团队按最小权限挂载，跨命名空间须经 ReferenceGrant 显式授权\n" +
      "• 原生标准字段：新版 CKA 明确纳入 3–5 道实操题",
      {
        x: 5.4, y: 3.28, w: 3.8, h: 1.24,
        fontSize: 9.7, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.28,
      }
    );

    warnBar(s, "排障关键：执行 kubectl describe gateway/httproute 检查 Accepted=True、Programmed=True 与 ResolvedRefs=True。", 4.78);
    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
