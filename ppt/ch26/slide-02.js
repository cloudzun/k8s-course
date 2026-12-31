// slide-02.js — 学习目标
"use strict";
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "新版大纲");
    const goals = [
      "掌握 CKS 考试核心参数、前置有效 CKA 要求、2026-06-18 CARE 联动续期新政与 PSI 白名单边界",
      "清晰掌握六大能力域权重分布，通过 26 项官方考点 ↔ 全书章节 / 实验映射定位个人薄弱环节",
      "练熟 10 大高频攻防速写卡：CIS、IMDS、RBAC、sha512、AppArmor/Seccomp、gVisor、etcd 加密、供应链、Webhook、Falco",
      "严守动 kube-apiserver.yaml 前 /tmp 备份与 crictl logs 急救纪律，按 2 小时四阶段稳妥推进",
      "依照 4–6 周冲刺路线图与考前自检清单完成 Killer.sh 模拟考，一次通关 CKS 认证",
    ];
    goals.forEach((g, i) => {
      const y = 1.24 + i * 0.72;
      numBadge(s, 0.65, y + 0.08, i + 1);
      s.addText(g, {
        x: 1.25, y, w: 8.15, h: 0.6,
        fontSize: 12.6, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.2,
      });
    });
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
