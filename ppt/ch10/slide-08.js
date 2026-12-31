// slide-08.js — IngressClass 与 pathType 三种路径语义
const { C, FONT, sectionTitle, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 8, title: "IngressClass 与 pathType 路径匹配" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "IngressClass 与 pathType 路径匹配", C.bgLight, "CKAD · CKS");

    card(s, 0.6, 1.02, 8.8, 0.94, C.primary);
    s.addText("spec.ingressClassName 与 IngressClass 绑定机制", {
      x: 0.85, y: 1.1, w: 8.3, h: 0.24,
      fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    s.addText(
      "• IngressClass（集群级）通过 spec.controller 指向具体实现（如 traefik.io/ingress-controller）\n" +
      "• 旧注解 kubernetes.io/ingress.class 已弃用，现代清单统一使用 spec.ingressClassName 显式声明，避免多控制器并存时误接管",
      {
        x: 0.85, y: 1.35, w: 8.3, h: 0.54,
        fontSize: 9.7, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.24,
      }
    );

    s.addText("networking.k8s.io/v1 必填 pathType（示例规则均为 path: /v1）：", {
      x: 0.6, y: 2.08, w: 8.8, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0,
    });

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.5, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.5, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 9.6, color: C.primaryDark, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "pathType", options: hdr }, { text: "匹配规则", options: hdr }, { text: "边界示例（path: /v1）", options: hdr }, { text: "适用场景", options: hdr }],
      [{ text: "Exact", options: mkF(0) }, { text: "大小写敏感\n逐字符完全相等", options: celA }, { text: "✓ /v1\n✗ /v1/、/v1/orders、/v10", options: { ...celA, fontFace: FONT.MONO } }, { text: "健康检查 /healthz\n精确回调接口", options: celA }],
      [{ text: "Prefix", options: mkF(1) }, { text: "基于 / 路径分段的\n前缀匹配（非字符串）", options: celB }, { text: "✓ /v1、/v1/、/v1/orders\n✗ /v10", options: { ...celB, fontFace: FONT.MONO } }, { text: "API 版本分组\n微服务子路径（最常用）", options: celB }],
      [{ text: "Implementation\nSpecific", options: mkF(0) }, { text: "由控制器自行解释\n跨控制器不可移植", options: celA }, { text: "行为随控制器实现而异", options: celA }, { text: "仅在依赖专有正则\n或特定语法时使用", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 0.6, y: 2.38, w: 8.8, colW: [1.55, 2.05, 2.9, 2.3],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.55,
    });

    warnBar(s, "关键细节：Prefix 规则 /v1 不会误命中 /v10；多条路径同时命中时按最长路径优先，长度相同时 Exact 优先于 Prefix。", 4.78);
    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
