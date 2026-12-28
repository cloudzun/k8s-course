// slide-16.js — 9.4 Gateway API 三层角色分离架构与 Envoy Gateway 选型
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, card, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 16, title: "Gateway API 核心架构" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Gateway API：面向角色的现代七层流量标准", C.bgLight, "CKA 必考");

    // 顶部三层角色分离流程
    archBox(s, 0.55, 1.18, 2.55, 1.38, "① GatewayClass", "基础设施团队（集群级）\n声明控制器实现：Envoy Gateway", "slate");
    arrowRight(s, 3.18, 1.76, 0.4, "实例化", C.primary);
    archBox(s, 3.65, 1.18, 2.65, 1.38, "② Gateway", "平台运维团队（入口治理）\n监听 80/443 · TLS Secret · 准入边界", "blue");
    arrowRight(s, 6.38, 1.76, 0.4, "挂载路由", C.accent);
    archBox(s, 6.85, 1.18, 2.6, 1.38, "③ HTTPRoute", "应用开发团队（业务路由）\nHost/Path/Header · 90%/10% 权重", "green");

    // 底部对比两张卡片
    card(s, 0.55, 2.82, 4.3, 1.78, C.danger);
    s.addText("为何加速告别社区 ingress-nginx？", {
      x: 0.82, y: 2.92, w: 3.85, h: 0.34,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0
    });
    s.addText("• 2026 年 3 月已正式归档退役（EOL），零安全补丁\n• 注解地狱：各厂商私自定义注解，跨集群难移植\n• 运维端口/证书与开发路由混杂在同一份 YAML", {
      x: 0.82, y: 3.3, w: 3.85, h: 1.2,
      fontSize: 10.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.32, margin: 0
    });

    card(s, 5.15, 2.82, 4.3, 1.78, C.primary);
    s.addText("控制器选型 & 迁移路径（实验 07 Lab 5）", {
      x: 5.42, y: 2.92, w: 3.85, h: 0.34,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText("• 课程主推：Envoy Gateway v1.10（CNCF 原生、轻量）\n• 备选：NGINX Gateway Fabric / Cilium Gateway API\n• 平滑迁移：并行部署 → ingress2gateway 翻译 → 切流", {
      x: 5.42, y: 3.3, w: 3.85, h: 1.2,
      fontSize: 10.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.32, margin: 0
    });

    warnBar(s, "CKA 排障关键：创建后用 kubectl describe gateway/httproute 核对 Accepted=True 与 ResolvedRefs=True。", 4.82);
  }
};
