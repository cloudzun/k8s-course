// slide-18.js — 思考题
const { C, FONT, SHAPE, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 18, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题", C.bgLight, "自检练习");
    const qs = [
      "Chart、Release 与 OCI 仓库分别解决什么问题？同一 Chart 安装两次会产生什么？",
      "Helm values 的覆盖优先级顺序是什么？为什么纯数字 tag 推荐用 --set-string？",
      "上线前执行 helm template 或 --dry-run=server 各自能捕获哪些问题？",
      "Helm 与 Kustomize 的核心机制差异是什么？什么场景下适合二者组合？",
      "从 Helm v3 迁往 v4（v3 2027-02 EOL）时，最易导致 CI 失败的 4 个破坏性变更是？",
      "GitOps（Argo CD / Flux）的 Pull 模式相比传统 Push 式 CI/CD 解决了什么痛点？",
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
    calloutBar(s, "考点标注：2026/2027 新版 CKA 域 1 已覆盖 Helm 与 Kustomize 基础实操；CKAD 重点考察 Chart 定制与回滚（实验 13）。", 4.76);
    slideFooter(s, "第 17 章 Helm v4 与 Kustomize");
  }
};
