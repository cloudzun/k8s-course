// slide-09.js — Reconcile() 三大黄金法则、Finalizer 与 status.conditions
const { C, FONT, sectionTitle, card, codeBlock, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 9, title: "Reconcile 三法则与 Finalizer" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Reconcile 三法则、Finalizer 与健康信号", C.bgLight, "控制器契约");

    const rules = [
      { t: "1. 面向状态（Level-triggered）", d: "控制器重启错过 10 次事件也没关系，只要重读当前实际状态并与 spec 比较，依然能准确收敛。", c: C.primary },
      { t: "2. 严格幂等（Idempotent）", d: "同一 CR 被连续执行 1 次和 100 次结果必须完全一致，绝不重复创建冲突 Job、Secret 或云盘。", c: C.accent },
      { t: "3. 快速失败与退避重试（Requeue）", d: "外部 API 抖动时切忌死循环阻塞；把原因写入 status.conditions 并返回 RequeueAfter 退避重试。", c: C.accentWarm },
      { t: "Finalizer：外部资源安全清理", d: "ownerReferences 管不住云盘/DNS/LB；删除带 finalizers 的 CR 先进入 Terminating，清理完毕并摘除标记后才从 etcd 删除。", c: C.cyan },
    ];
    rules.forEach((r, i) => {
      const y = 1.08 + i * 0.99;
      card(s, 0.55, y, 4.45, 0.89, r.c);
      s.addText(r.t, {
        x: 0.72, y: y + 0.08, w: 4.15, h: 0.24,
        fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0
      });
      s.addText(r.d, {
        x: 0.72, y: y + 0.34, w: 4.15, h: 0.48,
        fontSize: 9.0, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.2, margin: 0
      });
    });

    // 右侧：status.conditions 标准结构
    s.addText("读懂 CR 健康信号：status.conditions", {
      x: 5.2, y: 1.08, w: 4.25, h: 0.24,
      fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 5.2, 1.36, 4.25, 2.75, [
      "status:",
      "  # 若小于 metadata.generation，",
      "  # 说明控制器尚未调和到最新版本！",
      "  observedGeneration: 3",
      "  conditions:",
      "  - type: Accepted",
      "    status: \"True\"",
      "    reason: Accepted",
      "    message: \"Route is accepted\"",
      "    lastTransitionTime: \"2026-12-30T10:12:05Z\"",
      "  - type: ResolvedRefs",
      "    status: \"False\"",
      "    reason: BackendNotFound",
      "    message: \"Service missing-backend-svc",
      "              not found\"",
    ].join("\n"), 8.4);

    card(s, 5.2, 4.24, 4.25, 0.72, C.primary);
    s.addText("排查 CR 故障第一步", {
      x: 5.38, y: 4.32, w: 3.9, h: 0.22,
      fontSize: 10.0, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText("依次核对 status、reason、message 与 observedGeneration，再结合 Operator 控制器 Pod 日志定位。", {
      x: 5.38, y: 4.54, w: 3.9, h: 0.36,
      fontSize: 8.9, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.15, margin: 0
    });

    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
