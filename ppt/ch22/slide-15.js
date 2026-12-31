// slide-15.js — 三大真实生产排障微案例
const { C, SHAPE, FONT, sectionTitle, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "cases", index: 15, title: "生产排障微案例三则" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "三大高频生产排障微案例", C.bgWhite, "排障实战");

    const cases = [
      {
        badge: "案例 1 · CRD 升级",
        title: "Schema 变更与注解超限",
        color: C.danger,
        bg: C.bgDanger,
        symptom: "报错 may not be removed 或 annotations 超过 262144 字节。",
        cause: "① 客户端 apply 把整份大 CRD 塞进 last-applied 注解；② 直接删除了仍为 storage: true 的旧版本。",
        fix: "大 CRD 改用 kubectl apply --server-side --force-conflicts；切版本时先保留旧版本（storage: false），核查 status.storedVersions。",
      },
      {
        badge: "案例 2 · 删除阻塞",
        title: "CR / NS 卡在 Terminating",
        color: C.accentWarm,
        bg: C.bgWarn,
        symptom: "执行 kubectl delete ns demo 十多分钟仍卡在 Terminating。",
        cause: "CR 挂有 metadata.finalizers，但对应的 Operator 已被提前删除或 CrashLoopBackOff，无人清理并摘除标记。",
        fix: "先查卡住资源与 finalizers；优先恢复 Operator 自动清理；确认外部资源已清干净后，最后兜底 patch finalizers: null。",
      },
      {
        badge: "案例 3 · GitOps 震荡",
        title: "selfHeal 下反复 OutOfSync",
        color: C.primary,
        bg: C.bgBlue,
        symptom: "Argo CD 已开启自动自愈，但看板持续闪烁 OutOfSync，手动 Sync 几秒又变回。",
        cause: "双控制器打架：Git 写死 spec.replicas: 2，而 HPA 高峰扩到 5（或 Webhook 注入了未声明字段）。",
        fix: "执行 argocd app diff 定位冲突字段；从 Git Deployment 中移除 spec.replicas 交给 HPA；Webhook 字段配 ignoreDifferences。",
      },
    ];

    cases.forEach((cs, i) => {
      const x = 0.55 + i * 3.04;
      card(s, x, 1.12, 2.82, 3.68, cs.color);
      s.addShape(SHAPE.ROUND_RECT, {
        x: x + 0.14, y: 1.24, w: 2.54, h: 0.3,
        rectRadius: 0.05, fill: { color: cs.bg }
      });
      s.addText(cs.badge, {
        x: x + 0.14, y: 1.24, w: 2.54, h: 0.3,
        fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: cs.color, align: "center", valign: "middle", margin: 0
      });
      s.addText(cs.title, {
        x: x + 0.16, y: 1.64, w: 2.5, h: 0.32,
        fontSize: 11.4, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0
      });
      const blocks = [
        { l: "现象", v: cs.symptom },
        { l: "根因", v: cs.cause },
        { l: "解法", v: cs.fix },
      ];
      blocks.forEach((b, j) => {
        const y = 2.04 + j * 0.88;
        s.addText(b.l, {
          x: x + 0.16, y, w: 2.5, h: 0.2,
          fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: cs.color, margin: 0
        });
        s.addText(b.v, {
          x: x + 0.16, y: y + 0.2, w: 2.5, h: 0.62,
          fontSize: 8.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.2, margin: 0
        });
      });
    });

    s.addText("考场排障速查：遇到陌生 CR 切勿盲猜字段，立即执行 kubectl api-resources 与 kubectl explain <kind>.spec --recursive。", {
      x: 0.55, y: 4.94, w: 8.9, h: 0.3,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", valign: "middle", margin: 0
    });
    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
