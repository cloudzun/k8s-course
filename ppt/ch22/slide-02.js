// slide-02.js — 学习目标
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "5 项核心能力");
    const goals = [
      "说明为何需要 CRD / Operator 扩展 K8s，区分脚本、Helm、Operator 与 GitOps 的职责边界",
      "掌握 apiextensions.k8s.io/v1 CRD 核心结构：Schema、多版本、短名、打印列与 status 子资源",
      "画出 Operator 调和循环（Informer / WorkQueue / 幂等 Reconcile），掌握 Level 1–5 与 Helm 分工",
      "阐述 OpenGitOps 四大原则、Push vs Pull 差异，掌握 Argo CD 架构与 Argo CD vs Flux 选型",
      "独立排查三类高频故障：CRD Schema 变更冲突、Finalizer 卡 Terminating、OutOfSync 漂移循环",
    ];
    goals.forEach((g, i) => {
      const y = 1.32 + i * 0.68;
      numBadge(s, 0.7, y + 0.06, i + 1);
      s.addText(g, {
        x: 1.35, y, w: 8.0, h: 0.56,
        fontSize: 12.8, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.2
      });
    });
    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
