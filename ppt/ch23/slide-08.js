// slide-08.js — 应用层与访问层（Gateway API）
const { C, FONT, sectionTitle, card, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 8, title: "应用层与 Gateway API 访问层" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "应用层与访问层：Deployment + Service + Gateway API", C.bgWhite, "Envoy Gateway");

    card(s, 0.58, 1.15, 4.3, 2.28, C.primary);
    s.addText("应用层 · WordPress Deployment", { x: 0.86, y: 1.26, w: 3.85, h: 0.32, fontSize: 12.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    s.addText(
      "① PVC 挂载：wordpress-pvc 保存主题与上传文件\n" +
      "② 环境变量：WORDPRESS_DB_HOST=mysql（服务名）\n" +
      "③ 探针双保险：startup/readiness 就绪才接流量\n" +
      "④ 优雅终止：preStop sleep 5 配合滚动更新",
      { x: 0.86, y: 1.66, w: 3.85, h: 1.6, fontSize: 10.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.42, margin: 0 }
    );

    card(s, 5.12, 1.15, 4.3, 2.28, C.accent);
    s.addText("访问层 · Gateway API（替代 Ingress）", { x: 5.4, y: 1.26, w: 3.85, h: 0.32, fontSize: 12.8, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0 });
    s.addText(
      "① Service：wordpress ClusterIP + EndpointSlice\n" +
      "② Gateway：挂载 Envoy Gateway 监听 80/443 TLS\n" +
      "③ HTTPRoute：wp.example.com → wordpress:80\n" +
      "④ 迁移说明：社区 ingress-nginx 已 2026-03 EOL",
      { x: 5.4, y: 1.66, w: 3.85, h: 1.6, fontSize: 10.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.42, margin: 0 }
    );

    codeBlock(s, 0.58, 3.62, 8.84, 0.94,
      "# 验证 Gateway API 路由与完整访问链路（实验 11 Lab 4）\n" +
      "kubectl describe httproute wordpress-route -n wordpress   # 确认 Accepted=True / ResolvedRefs=True\n" +
      "curl -L -H \"Host: wp.example.com\" http://<GATEWAY_IP>/wp-admin/install.php",
      10.2);

    calloutBar(s, "逐层验证习惯：先 curl ClusterIP 确认 Service 转发正常，再验 HTTPRoute 状态与外部域名访问。", 4.76);
    slideFooter(s, "第 18 章 综合实战：WordPress 全流程");
  }
};
