// slide-05.js — WordPress 完整生产架构页（archBox + 矢量箭头重绘）
const { C, FONT, SHAPE, sectionTitle, archBox, arrowRight, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 5, title: "WordPress 完整生产架构" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "WordPress 完整生产架构（Gateway API 全链路）", C.bgWhite, "架构重绘");

    // 命名空间边界框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.45, y: 1.05, w: 9.1, h: 3.55, rectRadius: 0.1,
      fill: { color: "F8FAFC" }, line: { color: "326CE5", width: 1.1, dashType: "dash" },
    });
    s.addText("Namespace: wordpress（默认拒绝 + NetworkPolicy 东西向隔离边界）", {
      x: 0.65, y: 1.11, w: 6.2, h: 0.24,
      fontSize: 9.5, fontFace: FONT.SANS, bold: true, color: "1E3A8A", margin: 0,
    });

    // 上层：南北向流量入口链路
    archBox(s, 0.62, 1.48, 1.5, 1.05, "用户流量", "wp.example.com\nHTTPS :443", "amber");
    arrowRight(s, 2.18, 1.89, 0.34, "TLS", C.accentWarm);
    archBox(s, 2.58, 1.48, 2.38, 1.05, "Gateway API 入口", "Gateway + HTTPRoute\n(Envoy Gateway v1.10)\n替代已退役 ingress-nginx", "blue");
    arrowRight(s, 5.02, 1.89, 0.34, "路由", C.primary);
    archBox(s, 5.42, 1.48, 1.82, 1.05, "Service", "wordpress\nClusterIP :80\nEndpointSlice", "cyan");
    arrowRight(s, 7.3, 1.89, 0.32, "DNAT", C.cyan);
    archBox(s, 7.68, 1.48, 1.68, 1.05, "保护与弹性", "HPA (2–5 副本)\nPDB minAvail=1\n探针 + preStop", "slate");

    // 垂直连接：Service → WordPress Deployment
    arrowDown(s, 6.22, 2.57, 0.35, "转发", C.primary);

    // 下层：应用层 ↔ NetworkPolicy ↔ 数据层
    archBox(s, 0.62, 2.98, 2.45, 1.42, "WordPress Deployment", "无状态多副本 Web 前端\n挂载 wp-content PVC\n（生产多节点需 RWX）", "green");
    s.addText("⇄  TCP 3306\n（白名单放行）", {
      x: 3.12, y: 3.45, w: 1.18, h: 0.48,
      fontSize: 8.8, fontFace: FONT.SANS, bold: true, color: C.danger, align: "center", valign: "middle", margin: 0,
    });
    // NetworkPolicy 闸门框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 4.35, y: 2.98, w: 1.38, h: 1.42, rectRadius: 0.08,
      fill: { color: "FEF2F2" }, line: { color: "DC2626", width: 1.2 },
    });
    s.addText("NetworkPolicy\n零信任闸门\n\n仅放行\napp=wordpress\n→ mysql:3306\n+ DNS 53", {
      x: 4.41, y: 3.04, w: 1.26, h: 1.3,
      fontSize: 8.5, fontFace: FONT.SANS, bold: true, color: "991B1B", align: "center", valign: "middle", margin: 0, lineSpacingMultiple: 1.15,
    });
    arrowRight(s, 5.79, 3.58, 0.36, "允许", C.accent);
    archBox(s, 6.21, 2.98, 3.15, 1.42, "MySQL StatefulSet（有状态）", "稳定标识 mysql-0 + Headless Service\nvolumeClaimTemplates → 独立 PVC\n凭据：Secret mysql-pass（零明文）", "amber");

    // 隐形连线说明 WordPress 与 Service
    s.addShape(SHAPE.LINE, { x: 1.85, y: 2.75, w: 4.37, h: 0, line: { color: C.primary, width: 1.2, dashType: "dot" } });
    s.addShape(SHAPE.LINE, { x: 1.85, y: 2.75, w: 0, h: 0.22, line: { color: C.primary, width: 1.2 } });

    calloutBar(s, "读图原则：“一条现代入口（Gateway API）、两层分离（前端无状态 / 数据库有状态）、一道安全闸门（NetworkPolicy）”。", 4.76);
    slideFooter(s, "第 23 章 综合实战：WordPress 全流程");
  }
};
