// slide-04.js — 需求拆解
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 4, title: "需求拆解" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "需求拆解：一个博客站，五个架构子问题", C.bgWhite);
    s.addText("业务需求：发布一个 WordPress 博客站——域名 HTTPS 访问、数据不丢、流量大能扩容、内部最小权限隔离。", {
      x: 0.6, y: 1.02, w: 8.8, h: 0.36,
      fontSize: 12, fontFace: FONT.SANS, color: C.textBody, margin: 0, valign: "middle"
    });
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 12 };
    const cA = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 11.2, color: C.textDark, valign: "middle" };
    const cB = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 11.2, color: C.textDark, valign: "middle" };
    const mF = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.SANS, fontSize: 11.5, color: C.primary, bold: true, valign: "middle" });
    const rows = [
      [{ text: "子问题", options: hdr }, { text: "现代生产技术决策", options: hdr }, { text: "机制来源", options: hdr }],
      [{ text: "数据放哪？", options: mF(0) }, { text: "MySQL StatefulSet + Headless Service + 独立 PVC", options: cA }, { text: "第 5 / 10 章", options: cA }],
      [{ text: "凭据怎么管？", options: mF(1) }, { text: "Secret 注入（零明文；生产衔接 ESO/KMS v2）", options: cB }, { text: "第 8 / 13 章", options: cB }],
      [{ text: "前端怎么跑？", options: mF(0) }, { text: "WordPress Deployment + 探针 + preStop + HPA/PDB", options: cA }, { text: "第 4 / 5 / 7 章", options: cA }],
      [{ text: "流量怎么进？", options: mF(1) }, { text: "ClusterIP Service + Gateway API（Envoy Gateway）", options: cB }, { text: "第 10 章（主线）", options: cB }],
      [{ text: "内部怎么隔离？", options: mF(2) }, { text: "NetworkPolicy 仅允许 WordPress Pod 访问 MySQL:3306", options: cA }, { text: "第 10 章安全", options: cA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.6, y: 1.48, w: 8.8, colW: [1.9, 4.7, 2.2],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: [0.44, 0.52, 0.52, 0.52, 0.52, 0.52],
    });
    calloutBar(s, "架构思维：把业务需求逐条翻译成 Kubernetes 原生对象与隔离边界，拒绝“一个大容器全包”。", 4.76);
    slideFooter(s, "第 23 章 综合实战：WordPress 全流程");
  }
};
