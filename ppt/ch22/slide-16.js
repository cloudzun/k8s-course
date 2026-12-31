// slide-16.js — 本章小结与实验衔接
const { C, FONT, sectionTitle, numBadge, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 16, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结与实验衔接", C.bgLight, "实验 22");

    const items = [
      "平台扩展本质：把人工运维手册升级为 CRD + Operator + GitOps 声明式控制平面",
      "CRD 五大要素：<plural>.<group>、openAPIV3Schema/CEL、短名与打印列、subresources.status、仅 1 个 storage: true",
      "Operator 调和循环：Informer → Handler → WorkQueue → 幂等 Reconcile()；Helm 管部署态，Operator 管运行态",
      "GitOps 闭环：OpenGitOps 四原则（声明式 / 版本化 / 自动 Pull / 持续调和）；Argo CD 与 Flux 按需选型，严禁明文入库",
      "排障三板斧：大 CRD 用 SSA；Terminating 先查 Finalizer 与控制器；反复 OutOfSync 排查 HPA 双控制器打架",
    ];
    items.forEach((g, i) => {
      const y = 1.12 + i * 0.56;
      numBadge(s, 0.65, y + 0.04, i + 1);
      s.addText(g, {
        x: 1.24, y, w: 8.2, h: 0.48,
        fontSize: 11.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.15
      });
    });

    card(s, 0.55, 4.02, 8.9, 0.9, C.accent);
    s.addText("配套实操：实验 22（CRD / Operator 与 GitOps 持续交付）", {
      x: 0.75, y: 4.12, w: 5.5, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: "065F46", margin: 0
    });
    s.addText("Lab 1（必做）发现并解析内置 CRD   |   Lab 2（必做）注册 Backup CRD 并反测 Schema 拦截\nLab 3（推荐）观察 Envoy Gateway 调和与故障注入   |   Lab 4（推荐）Argo CD 漂移自愈实操", {
      x: 0.75, y: 4.38, w: 8.5, h: 0.46,
      fontSize: 9.4, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0
    });

    s.addText("衔接下一章：第 23 章 综合实战——将前 22 章核心机制总装为生产级 WordPress 站点。", {
      x: 0.55, y: 5.02, w: 8.9, h: 0.26,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0
    });
    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
