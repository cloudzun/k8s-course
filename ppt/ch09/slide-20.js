// slide-20.js — 9.6 综合走查：基于 Gateway API 的完整五跳访问链路
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 20, title: "综合走查：完整访问路径" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "综合走查：外部请求到达 Pod 的全链路", C.bgWhite, "排障全景图");

    // 第一行：外部 → DNS → Envoy Gateway
    archBox(s, 0.55, 1.25, 2.25, 1.25, "① 用户浏览器", "https://shop.example.com\n发起外部 HTTPS 请求", "amber");
    arrowRight(s, 2.86, 1.76, 0.38, "", C.primary);
    archBox(s, 3.3, 1.25, 2.3, 1.25, "② 外部 DNS 解析", "域名 → 公网 LB / 节点 IP\n定位集群入口地址", "slate");
    arrowRight(s, 5.66, 1.76, 0.38, "", C.primary);
    archBox(s, 6.1, 1.25, 3.35, 1.25, "③ Envoy Gateway（Gateway API）", "TLS 终止（443）+ HTTPRoute 匹配\n支持 90%/10% 金丝雀权重分流", "blue");

    // 向下折返
    arrowDown(s, 7.66, 2.55, 0.38, "路由至 Service", C.primary);

    // 第二行：Service → 内核 DNAT → Pod → MySQL
    archBox(s, 6.55, 3.0, 2.9, 1.32, "④ Service + EndpointSlice", "固定 ClusterIP 四层入口\n实时追踪 Ready 后端 Pod", "cyan");
    s.addText("← 内核 DNAT\n(kube-proxy)", {
      x: 5.45, y: 3.42, w: 1.08, h: 0.45,
      fontSize: 9, fontFace: FONT.SANS, bold: true, color: C.primary, align: "center", margin: 0
    });
    archBox(s, 3.15, 3.0, 2.28, 1.32, "⑤ 业务 Pod 容器", "处理业务逻辑\n受 NetworkPolicy 保护", "green");
    s.addText("← CoreDNS\nmysql.prod.svc", {
      x: 2.02, y: 3.42, w: 1.1, h: 0.45,
      fontSize: 9, fontFace: FONT.SANS, bold: true, color: C.accent, align: "center", margin: 0
    });
    archBox(s, 0.55, 3.0, 1.45, 1.32, "⑥ MySQL", "StatefulSet\nHeadless + PVC", "amber");

    calloutBar(s, "分层二分排障法：curl Pod IP → curl ClusterIP / 查 EndpointSlice → nslookup CoreDNS → describe Gateway/HTTPRoute。", 4.8);
  }
};
