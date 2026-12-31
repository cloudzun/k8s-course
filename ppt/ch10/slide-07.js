// slide-07.js — 分隔页：标准 Ingress 核心机制与 TLS 终止
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 7, title: "标准 Ingress 核心机制与 TLS 终止" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 02", "标准 Ingress 核心机制与 TLS 终止", [
      "ingressClassName 与 IngressClass 绑定机制（淘汰旧注解）",
      "pathType 三种路径匹配语义：Exact / Prefix / ImplementationSpecific",
      "kubernetes.io/tls Secret、SNI 握手、SAN 扩展与 TLS 终止工作流",
      "从已退役 ingress-nginx 平滑迁移至 Gateway API 的四步法",
    ]);
  },
};
