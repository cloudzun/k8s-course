// slide-17.js — 主动演练：混沌工程思想
const { C, FONT, sectionTitle, card, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "cards", index: 17, title: "主动演练：混沌工程思想" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "主动演练：混沌工程三步最小实践", C.bgWhite, "实验 20 Lab 5");
    s.addText("“故障早晚会来，不如在白天有人值班时受控地让它来一次”——验证系统宣称的自愈能力真的有效：", {
      x: 0.55, y: 1.08, w: 8.9, h: 0.34,
      fontSize: 12.2, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });

    const drills = [
      {
        n: 1, t: "杀 Pod 演练", c: C.primary,
        cmd: "kubectl delete pod <pod>\nkubectl get pods -w",
        d: "验证 ReplicaSet 秒级拉起新 Pod，且期间用户请求 0 报错（检验多副本 + readinessProbe）。"
      },
      {
        n: 2, t: "节点失联演练", c: C.accentWarm,
        cmd: "systemctl stop kubelet\n# 观察 40s / 300s 行为",
        d: "验证节点 40s 标 NotReady、等待 300s 驱逐容忍期后 Pod 在健康节点重建（检验容灾时效）。"
      },
      {
        n: 3, t: "探针失效演练", c: C.accent,
        cmd: "# 破坏 readiness 路径\nkubectl get endpointslice -w",
        d: "验证故障副本被立即移出 EndpointSlice，Service 只把流量打给健康副本（检验摘流闭环）。"
      },
    ];
    drills.forEach((dr, i) => {
      const x = 0.55 + i * 3.05;
      card(s, x, 1.56, 2.8, 2.88, dr.c);
      numBadge(s, x + 0.2, 1.72, dr.n, dr.c);
      s.addText(dr.t, {
        x: x + 0.72, y: 1.74, w: 1.9, h: 0.36,
        fontSize: 13.5, fontFace: FONT.SANS, bold: true, color: dr.c, valign: "middle", margin: 0
      });
      s.addText(dr.cmd, {
        x: x + 0.2, y: 2.26, w: 2.4, h: 0.68,
        fontSize: 9.2, fontFace: FONT.MONO, color: C.primaryDark, lineSpacingMultiple: 1.25, margin: 0
      });
      s.addText(dr.d, {
        x: x + 0.2, y: 3.04, w: 2.4, h: 1.2,
        fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.3, margin: 0
      });
    });

    calloutBar(s, "可靠性三件套 = 发布不中断 (0/1) + 下线不丢请求 (preStop) + 驱逐有保护 (PDB)，再辅以定期演练验证。", 4.74);
    slideFooter(s, "第 20 章 · 故障排查与可靠性");
  }
};
