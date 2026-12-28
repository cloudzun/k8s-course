// slide-09.js — RED / USE 黄金指标与 Alertmanager 告警收敛
const { C, FONT, sectionTitle, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "cards", index: 9, title: "RED / USE 黄金指标与告警收敛" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "RED / USE 黄金指标与告警收敛设计", C.bgWhite, "生产方法论");

    // 卡片 1：RED
    card(s, 0.55, 1.18, 2.8, 2.55, C.primary);
    s.addText("RED（面向业务/服务）", {
      x: 0.78, y: 1.32, w: 2.35, h: 0.34,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText(
      "适用：微服务 / Gateway / API\n\n" +
      "• R - Rate（请求速率 QPS）\n" +
      "• E - Errors（HTTP 5xx 错误率）\n" +
      "• D - Duration（P50 / P95 / P99）\n\n" +
      "回答：“客户体验还好吗？”",
      { x: 0.78, y: 1.72, w: 2.35, h: 1.85, fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0 }
    );

    // 卡片 2：USE
    card(s, 3.6, 1.18, 2.8, 2.55, C.cyan);
    s.addText("USE（面向资源/节点）", {
      x: 3.83, y: 1.32, w: 2.35, h: 0.34,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.cyan, margin: 0
    });
    s.addText(
      "适用：Node / 盘 / 网 / etcd\n\n" +
      "• U - Utilization（利用率 %）\n" +
      "• S - Saturation（饱和度/排队）\n" +
      "• E - Errors（硬件/IO/丢包）\n\n" +
      "回答：“机器快撑爆了吗？”",
      { x: 3.83, y: 1.72, w: 2.35, h: 1.85, fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0 }
    );

    // 卡片 3：Alertmanager 收敛
    card(s, 6.65, 1.18, 2.8, 2.55, C.danger);
    s.addText("Alertmanager 四条收敛", {
      x: 6.88, y: 1.32, w: 2.35, h: 0.34,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0
    });
    s.addText(
      "防告警疲劳核心设计：\n\n" +
      "• 分级路由：P0 电话 / P1 群\n" +
      "• for: 5m 防瞬时毛刺误报\n" +
      "• group_by 聚合 50 条→1 条\n" +
      "• inhibit_rules 根因抑制噪音",
      { x: 6.88, y: 1.72, w: 2.35, h: 1.85, fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0 }
    );

    // 真实微案例提示条
    card(s, 0.55, 3.92, 8.9, 0.72, C.accentWarm);
    s.addText("微案例：某节点闪断引发 300 条 Pod 告警淹没群聊——补齐 inhibit_rules（NodeNotReady 抑制衍生 Pod 告警）+ runbook_url 彻底解决。", {
      x: 0.82, y: 3.98, w: 8.4, h: 0.6,
      fontSize: 10.8, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
    });

    calloutBar(s, "告警铁律：优先对“用户症状 / SLO Burn Rate”半夜叫人，而不是单台机器 CPU > 80%！", 4.76);
    slideFooter(s, "第 15 章 · 可观测性：监控、日志与事件");
  }
};
