// slide-22.js — 思考题
const { C, SHAPE, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 22, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "思考题", C.bgWhite, "CKA 考点");
    const qs = [
      "没有 metrics-server 时，HPA 会怎样？kubectl top 会怎样？",
      "某 Pod 没配 requests，HPA 的 CPU 利用率指标为什么显示 <unknown>？",
      "为什么缩容稳定窗口（5 分钟）默认比扩容长？如果把两个窗口都设 0 会发生什么？",
      "In-Place 原地垂直扩缩（v1.35 GA）有哪些硬边界？什么情况下会出现 Deferred？",
      "Pod-level resources（v1.38 GA）解决了什么痛点？升级 v1.38 滚动更新时有哪些典型准入坑？",
      "LimitRange 与 ResourceQuota 的管辖范围分别是什么？“exceeded quota”和“Forbidden”各来自哪层？",
    ];
    qs.forEach((q, i) => {
      const y = 1.15 + i * 0.56;
      s.addShape(SHAPE.ELLIPSE, { x: 0.7, y: y + 0.04, w: 0.36, h: 0.36, fill: { color: (i === 3 || i === 4) ? C.accent : C.primary } });
      s.addText(String(i + 1), {
        x: 0.7, y: y + 0.04, w: 0.36, h: 0.36,
        fontSize: 11.5, fontFace: FONT.SANS, color: C.textLight, bold: true,
        align: "center", valign: "middle", margin: 0
      });
      s.addText(q, {
        x: 1.22, y, w: 8.2, h: 0.48,
        fontSize: 11.6, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "CKA 考点（域 2/5）：kubectl autoscale / top；HPA 公式与稳定窗口；LimitRange / ResourceQuota 拦截；In-Place 原地扩缩核心概念。", 4.74);
    slideFooter(s, "第 7 章 自动扩缩与资源治理 · Kubernetes v1.38");
  }
};
