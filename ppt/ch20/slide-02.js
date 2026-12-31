// slide-02.js — 学习目标（v3.0）
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "CKA 域 5 · 30%");
    const goals = [
      "熟练运用五层分层排障决策树（Node → Pod → Container → Network → Storage）",
      "快速定位五大经典故障（Pending / ImagePullBackOff / CrashLoop / Service 不通 / NotReady）",
      "掌握 CrashLoopBackOff 退出码全解（0 / 1 / 2 / 126 / 127 / 137 / 139 / 143）",
      "使用 kubectl debug 三种官方路径（临时容器 / 副本 / 节点调试）与 crictl 排障",
      "掌握零中断滚动更新（0/1）、优雅终止全时序（消除摘流量 502 竞态）",
      "准确计算 PodDisruptionBudget (PDB) 允许驱逐数与理解“仅管自愿中断”边界",
      "落地 SRE SLO / Error Budget 月度预算、Burn Rate 告警与无指责复盘文化",
    ];
    goals.forEach((g, i) => {
      const y = 1.2 + i * 0.56;
      numBadge(s, 0.7, y + 0.04, i + 1);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.48,
        fontSize: 12.6, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    slideFooter(s, "第 16 章 · 故障排查与可靠性（CKA 最高权重 30% 域）");
  }
};
