// slide-03.js — 分隔页：Gateway API 现代七层流量管理标准
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 3, title: "Gateway API：现代七层流量管理标准" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 01", "Gateway API：现代七层流量管理标准", [
      "历史转折：社区 ingress-nginx 已于 2026 年 3 月归档退役（EOL）",
      "面向角色三层分离：GatewayClass → Gateway → HTTPRoute",
      "无厂商注解原生支持 Header 路由、90/10 金丝雀权重与 TLS 终止",
      "双轨选型：CKA 主线 Envoy Gateway v1.10 · Ingress 实验 Traefik v3.8",
    ]);
  },
};
