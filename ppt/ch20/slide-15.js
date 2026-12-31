// slide-15.js — 发布可靠性与优雅终止全时序（去除编号前缀 + 矢量时序条）
const { C, FONT, sectionTitle, card, codeBlock, archBox, arrowRight, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "mixed", index: 15, title: "发布可靠性与优雅终止全时序" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "发布可靠性与优雅终止全时序", C.bgWhite, "零中断发布");

    // 上部：发布策略调优
    card(s, 0.55, 1.12, 8.9, 1.32, C.primary);
    s.addText("滚动更新调优：核心服务必配 0 / 1 + readinessProbe", {
      x: 0.82, y: 1.24, w: 5.0, h: 0.3,
      fontSize: 12.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText("• 默认 25%/25% 允许短暂减少可用副本；核心服务设为 0/1 确保任何时刻容量只多不少\n• 前提条件：必须配置有效的 readinessProbe——无探针的滚动更新等于“盲更新”", {
      x: 0.82, y: 1.6, w: 5.3, h: 0.72,
      fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.3, margin: 0
    });
    codeBlock(s, 6.28, 1.28, 2.95, 0.96,
      "strategy:\n" +
      "  rollingUpdate:\n" +
      "    maxUnavailable: 0\n" +
      "    maxSurge: 1",
      9.4
    );

    // 下部：优雅终止全时序（archBox + arrowRight）
    s.addText("下线可靠性：优雅终止全时序（消除摘流量 502 竞态）", {
      x: 0.55, y: 2.66, w: 8.9, h: 0.3,
      fontSize: 12.8, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    archBox(s, 0.55, 3.04, 1.62, 1.18, "① 触发删除", "Pod 状态转\nTerminating\n双线并发启动", "amber");
    arrowRight(s, 2.22, 3.52, 0.28, "", C.accentWarm);
    archBox(s, 2.55, 3.04, 1.65, 1.18, "② 摘除流量", "Endpoints/IPVS\n异步刷新规则\n(耗数秒!)", "blue");
    arrowRight(s, 4.25, 3.52, 0.28, "", C.primary);
    archBox(s, 4.58, 3.04, 1.65, 1.18, "③ preStop 钩子", "sleep 5~10s\n等摘流量完毕\n消除 502 竞态", "cyan");
    arrowRight(s, 6.28, 3.52, 0.28, "", C.primary);
    archBox(s, 6.61, 3.04, 1.38, 1.18, "④ SIGTERM", "应用停止接新\n排空在途请求\n(grace 期)", "green");
    arrowRight(s, 8.04, 3.52, 0.24, "", C.danger);
    archBox(s, 8.33, 3.04, 1.12, 1.18, "⑤ SIGKILL", "超时强杀\n默认 30s\n退出码 137", "red");

    s.addText("注意：摘流量（kube-proxy/Envoy）与 preStop 是并行触发的，preStop 里 sleep 5~10s 才能彻底避免新请求打到已退出容器。", {
      x: 0.55, y: 4.32, w: 8.9, h: 0.34,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textMid, margin: 0
    });
    calloutBar(s, "生产标配：maxUnavailable: 0 + readinessProbe + preStop sleep + 足够的 terminationGracePeriodSeconds。", 4.76);
    slideFooter(s, "第 20 章 · 故障排查与可靠性");
  }
};
