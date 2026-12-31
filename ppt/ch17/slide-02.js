// slide-02.js — 学习目标
"use strict";
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "CKS 域 6");
    const goals = [
      "解释静态扫描为何无法替代运行时检测，画出 Falco modern eBPF 架构并对比 Tetragon 选型逻辑",
      "熟练编写与调优 Falco 规则三要素（list、macro、rule），掌握 output 格式、priority 与 override",
      "识别 MITRE 容器攻击链阶段，严格执行“隔离 → 保留证据 → 溯源 → 根除”四步应急响应",
      "在节点上完成 crictl → 宿主机 PID → /proc → lsof → ss → strace 的零侵入取证闭环",
      "落地容器运行时不可变性：readOnlyRootFilesystem、最小 emptyDir、精简镜像与启动校验",
      "衔接 Audit Policy，使用 jq 从 JSON 审计日志还原入侵时间线并处置真实生产应急微案例",
    ];
    goals.forEach((g, i) => {
      const y = 1.2 + i * 0.62;
      numBadge(s, 0.65, y + 0.06, i + 1);
      s.addText(g, {
        x: 1.25, y, w: 8.15, h: 0.54,
        fontSize: 12.6, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.18,
      });
    });
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
