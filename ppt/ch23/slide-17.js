// slide-17.js — 思考题
const { C, FONT, SHAPE, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 17, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题", C.bgLight, "自检练习");
    const qs = [
      "为什么 WordPress 前端适合 Deployment 多副本，而 MySQL 必须用 StatefulSet？",
      "若集群默认 StorageClass 为 local-path（RWO），WordPress 扩到 5 副本会遇到什么跨节点限制？怎么解？",
      "改用 Gateway API 后，外网访问 wp.example.com 返回 404 时，应优先检查哪两个 Status.Conditions？",
      "为什么规范清理顺序要求“先删 HTTPRoute/HPA，再删 Deployment，最后确认再删 PVC”？",
      "如何配置一条 NetworkPolicy 实现“仅允许 WordPress Pod 访问 MySQL:3306，同时不中断 DNS 解析”？",
      "请用一句话解释 CRD、Operator 与 Reconcile() 幂等调和循环三者的关系。",
    ];
    qs.forEach((q, i) => {
      const y = 1.15 + i * 0.57;
      s.addShape(SHAPE.ELLIPSE, { x: 0.68, y: y + 0.08, w: 0.36, h: 0.36, fill: { color: C.primary } });
      s.addText(String(i + 1), {
        x: 0.68, y: y + 0.08, w: 0.36, h: 0.36,
        fontSize: 11.5, fontFace: FONT.SANS, color: C.textLight, bold: true,
        align: "center", valign: "middle", margin: 0
      });
      s.addText(q, {
        x: 1.2, y, w: 8.2, h: 0.52,
        fontSize: 12, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "CKA 全 5 域综合：Secret / PVC / Gateway API / NetworkPolicy / HPA / PDB / CRD——独立完成实验 23 即达标。", 4.76);
    slideFooter(s, "第 23 章 综合实战：WordPress 全流程");
  }
};
