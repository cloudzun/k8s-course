// slide-15.js — 端到端全链路走查与分层二分排障
const { C, FONT, sectionTitle, archBox, arrowRight, arrowLeft, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 15, title: "端到端全链路走查与分层二分排障" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "端到端全链路走查与分层二分排障", C.bgLight, "排障全景图");

    // 第一行：外部 → DNS → Gateway / Ingress
    archBox(s, 0.6, 1.24, 2.2, 1.26, "① 用户浏览器", "https://shop.example.com\n发起外部 HTTPS 请求", "amber");
    arrowRight(s, 2.86, 1.76, 0.38, "解析", C.primary);
    archBox(s, 3.3, 1.24, 2.3, 1.26, "② 外部 DNS 解析", "域名 → 公网 LB / 节点 IP\n定位集群七层入口", "slate");
    arrowRight(s, 5.66, 1.76, 0.38, "HTTPS", C.primary);
    archBox(s, 6.1, 1.24, 3.3, 1.26, "③ Gateway / Ingress (80/443)", "Envoy Gateway / Traefik\nTLS 终止 + 路由匹配与权重分流", "blue");

    // 向下折返
    arrowDown(s, 7.64, 2.56, 0.38, "路由至 Service", C.primary);

    // 第二行：从右向左 MySQL ← 业务 Pod ← Service
    archBox(s, 6.45, 3.0, 2.95, 1.32, "④ Service + EndpointSlice", "固定 ClusterIP 四层入口\n追踪 Ready 后端 Pod", "cyan");
    arrowLeft(s, 5.56, 3.55, 0.82, "内核 DNAT", C.primary);
    archBox(s, 3.16, 3.0, 2.34, 1.32, "⑤ 业务 Pod 容器", "受 NetworkPolicy 白名单\n与 IMDS 阻断策略保护", "green");
    arrowLeft(s, 2.26, 3.55, 0.82, "CoreDNS", C.accent);
    archBox(s, 0.6, 3.0, 1.6, 1.32, "⑥ MySQL DB", "StatefulSet\nHeadless + PVC", "amber");

    calloutBar(s, "分层二分排障法：curl Pod IP → curl ClusterIP / 查 EndpointSlice → nslookup CoreDNS → describe Gateway/Ingress 与 TLS → 查 NP。", 4.78);
    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
