// slide-16.js — 本章小结与实验指引
"use strict";
const { C, FONT, sectionTitle, numBadge, card, pillTag, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 16, title: "本章小结与实验指引" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结与实验指引", C.bgWhite, "CKS 域 6 结课");

    const items = [
      "运行时检测不可替代：Falco（modern_ebpf）无侵入监听内核 syscall，补齐 0-Day、凭据滥用与漂移盲区；需主动 SIGKILL 再评估 Tetragon",
      "规则与降噪：list + macro + rule 三要素与 override: 统一放 falco_rules.local.yaml；重启前必跑 falco -V 校验，牢记 output 精确格式",
      "四步应急与五板斧取证：严守隔离 → 保现场 → 溯源 → 根除，掌握 crictl → 宿主机 PID → /proc → lsof → ss → strace 证据链",
      "不可变容器防线：readOnlyRootFilesystem + 最小 emptyDir、nonRoot、drop ALL、精简镜像与 @sha256 锁定，持续 jq 扫存量风险",
      "审计溯源闭环：衔接 Audit Policy（secrets 仅 Metadata），用 jq 按 pods/exec（101）、403 与可疑 SA 交叉对齐 Falco 时间线",
    ];
    items.forEach((g, i) => {
      const y = 1.12 + i * 0.57;
      numBadge(s, 0.55, y + 0.04, i + 1);
      s.addText(g, {
        x: 1.15, y, w: 5.25, h: 0.5,
        fontSize: 10.3, fontFace: FONT.SANS, color: C.textDark,
        valign: "middle", margin: 0, lineSpacingMultiple: 1.16,
      });
    });

    // 右侧：实验 17 导览卡
    card(s, 6.62, 1.12, 2.83, 3.0, C.accent);
    pillTag(s, 6.84, 1.28, 1.85, "配套：实验 17", C.bgAccent, C.accent);
    const labs = [
      "Lab 1（必做）：Falco modern_ebpf 部署与自定义规则告警",
      "Lab 2（必做）：异常进程 crictl / /proc / lsof / ss / strace 取证",
      "Lab 3（必做）：只读根 + 去特权 + 最小 emptyDir 不可变加固",
      "Lab 4（推荐）：Audit 日志 pods/exec 与 jq 入侵溯源演练",
    ];
    s.addText(labs.join("\n\n"), {
      x: 6.84, y: 1.72, w: 2.42, h: 2.24,
      fontSize: 9.6, fontFace: FONT.SANS, color: C.textBody,
      valign: "top", margin: 0, lineSpacingMultiple: 1.2,
    });

    // 底部衔接条
    s.addText("衔接后续：CKS 安全核心篇（第 14–17 章）至此全覆盖！下一章进入《第 18 章 集群运维、升级、API 弃用迁移与灾备》。", {
      x: 0.55, y: 4.56, w: 8.9, h: 0.54,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark,
      fill: { color: C.bgBlue }, align: "center", valign: "middle", margin: 0,
    });
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
