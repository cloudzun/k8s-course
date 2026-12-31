// slide-02.js — 学习目标
const { C, FONT, sectionTitle, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "备考冲刺");
    const goals = [
      "准确掌握新版 CKA 规则：120 分钟 / 66% 及格 / PSI 浏览器官方文档白名单",
      "攻克三大高频增量考点：Gateway API（3–5 题）、Helm v4 / Kustomize、CRD / Operator 排查",
      "按五大域梳理命令与章节定位（域 5 排障 30% + 域 1 架构 25% = 55% 核心盘）",
      "掌握极速答题武器：alias / kuberc（v1.38 GA）/ dry-run / jsonpath / tmux",
      "识别 v1.37→v1.38 版本陷阱与 7 大无声扣分项，执行 4–6 周备考冲刺计划",
    ];
    goals.forEach((g, i) => {
      const y = 1.22 + i * 0.68;
      numBadge(s, 0.7, y + 0.06, i + 1, i === 1 ? C.accent : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.54,
        fontSize: 12.8, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "核心心法：CKA 是 100% 实操考试——“会查白名单文档、手快、切对集群、验证结果”决定通过率。", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
