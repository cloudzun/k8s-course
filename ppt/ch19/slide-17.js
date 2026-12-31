// slide-17.js — 排障入口：四信号实战联动走查
const { C, FONT, sectionTitle, archBox, arrowRight, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "process", index: 17, title: "四信号实战联动走查" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "排障入口：四信号如何配合定位 502 故障", C.bgWhite, "实验 20 Lab 1");
    s.addText("以“订单 API 突发 502 报错”为例，展示四信号逐层收窄根因的标准动作：", {
      x: 0.55, y: 1.06, w: 8.9, h: 0.3,
      fontSize: 12, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });

    archBox(s, 0.55, 1.54, 1.62, 1.38, "① 现象告警", "Metrics 发现\n5xx 错误率 > 1%\n触发 P0 告警", "red");
    arrowRight(s, 2.22, 2.12, 0.28, "", C.danger);
    archBox(s, 2.55, 1.54, 1.62, 1.38, "② Events 指方向", "get events -A\n看到 Unhealthy /\nBackOff 锁定 Pod", "amber");
    arrowRight(s, 4.22, 2.12, 0.28, "", C.accentWarm);
    archBox(s, 4.55, 1.54, 1.62, 1.38, "③ Logs 给细节", "logs --previous\n或 LogQL 过滤\n见 OutOfMemory", "blue");
    arrowRight(s, 6.22, 2.12, 0.28, "", C.primary);
    archBox(s, 6.55, 1.54, 1.48, 1.38, "④ Traces/指标", "Trace 定位慢环\ntop pod 佐证\n内存超 limit", "cyan");
    arrowRight(s, 8.08, 2.12, 0.25, "", C.accent);
    archBox(s, 8.38, 1.54, 1.07, 1.38, "⑤ 修复验证", "调整 limit\n验证 5xx\n归零闭环", "green");

    card(s, 0.55, 3.24, 8.9, 1.3, C.primary);
    s.addText("对应第 20 章排障三板斧（命令行即时取证）", {
      x: 0.8, y: 3.36, w: 8.4, h: 0.3,
      fontSize: 12.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText(
      "kubectl describe pod <pod>                # 看 Events 段与 Last State (OOMKilled / Exit Code 137)\n" +
      "kubectl logs <pod> --previous             # 抓崩溃前一刻的应用报错堆栈\n" +
      "kubectl top pod <pod> --containers        # 核对内存 Working Set 是否逼近 limits",
      {
        x: 0.8, y: 3.74, w: 8.4, h: 0.72,
        fontSize: 10, fontFace: FONT.MONO, color: C.textDark, lineSpacingMultiple: 1.32, margin: 0
      }
    );

    calloutBar(s, "分工记忆：Metrics 发现问题 → Events 指方向 → Traces 定位慢跨度 → Logs 给细节（第 20 章系统展开）。", 4.76);
    slideFooter(s, "第 19 章 · 可观测性：监控、日志与事件");
  }
};
