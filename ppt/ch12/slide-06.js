// slide-06.js — 两种身份与认证方式
const { C, FONT, sectionTitle, numBadge } = require("./common");
module.exports = {
  slideConfig: { type: "mixed", index: 6, title: "两种身份与认证方式" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "两种身份与主流认证方式", C.bgLight);
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.5, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.5, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.5, color: C.primary, bold: true, valign: "middle", align: "center" });
    s.addTable([
      [{ text: "身份主体", options: hdr }, { text: "使用对象", options: hdr }, { text: "主要凭据", options: hdr }, { text: "用户名格式", options: hdr }],
      [{ text: "User", options: mkF(0) }, { text: "人（管理员 / 研发）", options: celA }, { text: "X.509 证书 / OIDC JWT", options: celB }, { text: "train / oidc:alice@corp", options: celA }],
      [{ text: "ServiceAccount", options: mkF(1) }, { text: "程序（Pod / CI 流水线）", options: celB }, { text: "Bound SA Token (JWT)", options: celA }, { text: "system:serviceaccount:<ns>:<name>", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.15, w: 8.9, colW: [1.7, 2.2, 2.2, 2.8],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.48
    });
    s.addText("注意：Kubernetes 没有 User 资源对象（外部凭据驱动）；ServiceAccount 是集群内真实存在的命名空间级对象。", {
      x: 0.55, y: 2.72, w: 8.9, h: 0.28, fontSize: 10.8, fontFace: FONT.SANS, color: C.textMid, margin: 0
    });
    s.addText("API Server 主流认证链路（按生产推荐度）", {
      x: 0.55, y: 3.12, w: 8.9, h: 0.3, fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    const ways = [
      "X.509 客户端证书：kubeconfig 携带证书，apiserver 用 CA 校验（适合少量管理员与组件通信）",
      "OIDC 企业单点登录：Keycloak / Dex / Okta / Entra ID（生产大量人员认证的事实标准）",
      "Bound ServiceAccount Token：Authorization: Bearer <jwt>（v1.24+ 默认短期绑定，自动轮换）",
      "Webhook 认证：委托外部认证服务校验（多云/定制 IAM 网关集成）",
    ];
    ways.forEach((w, i) => {
      const y = 3.5 + i * 0.46;
      numBadge(s, 0.6, y + 0.01, i + 1, i === 1 ? C.accent : C.primary);
      s.addText(w, {
        x: 1.14, y, w: 8.3, h: 0.4,
        fontSize: 10.8, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
  }
};
