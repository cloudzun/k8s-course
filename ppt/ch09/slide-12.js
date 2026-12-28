// slide-12.js — 分隔页 9.4（升级为 Gateway API 主线 + Ingress 迁移）
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 12, title: "Gateway API 与七层流量管理" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "9.4", "Gateway API 与七层流量管理", [
      "历史转折：社区 ingress-nginx 已于 2026-03 归档退役（EOL）",
      "Gateway API 三层角色分离：GatewayClass → Gateway → HTTPRoute",
      "无注解原生能力：域名/路径路由、TLS 终止、90%/10% 金丝雀分流",
      "选型与迁移：Envoy Gateway v1.10 落地与存量 Ingress 平滑迁移"
    ]);
  }
};
