// slide-20.js — 本章小结
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 20, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结", C.bgLight, "CKA 30% 核心");
    const items = [
      "五层决策树：Node → Pod → Container → Network → Storage，另加控制面失联兜底（crictl + manifests）",
      "证据链与三条铁律：现象 → Events → Logs → 指标 → 根因；报错即答案、先恢复再排查、一次只改一个",
      "五大经典故障：Pending / ImagePullBackOff / CrashLoopBackOff（退出码全解）/ Service 不通 / Node NotReady",
      "排障利器：kubectl debug 三路径（临时容器 / 副本 / 节点调试），无需动辄 SSH 进宿主机",
      "可靠性三件套：滚动更新 0/1 + readinessProbe、优雅终止 preStop 消除 502 竞态、PDB 计算（只管自愿中断）",
      "SRE 制度化：SLO / Error Budget 月度预算、Burn Rate 多窗口告警与 72 小时无指责复盘",
    ];
    items.forEach((g, i) => {
      const y = 1.22 + i * 0.62;
      numBadge(s, 0.65, y + 0.05, i + 1);
      s.addText(g, {
        x: 1.28, y, w: 8.1, h: 0.56,
        fontSize: 12.2, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    s.addText("衔接：综合实战将串联全书机制，运用五层排障决策树与可观测性信号完成全链路故障定位。", {
      x: 0.6, y: 4.98, w: 8.8, h: 0.3,
      fontSize: 11, fontFace: FONT.SANS, italic: true, color: C.textMid, margin: 0
    });
    slideFooter(s, "第 20 章 · 故障排查与可靠性");
  }
};
