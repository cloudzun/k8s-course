// slide-05.js — 证据链思维（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 5, title: "证据链思维" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "证据链思维：现象 → 事件 → 日志 → 指标 → 根因", C.bgLight, "整合第 19 章");
    s.addText("切忌无头苍蝇般乱重启或改 YAML——严格沿证据链逐层取证：", {
      x: 0.55, y: 1.06, w: 8.9, h: 0.3,
      fontSize: 12.2, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });

    archBox(s, 0.55, 1.54, 1.55, 1.38, "① 现象", "用户报错 / 502\nPod 异常状态\nAlertmanager", "red");
    arrowRight(s, 2.15, 2.12, 0.28, "", C.danger);
    archBox(s, 2.48, 1.54, 1.62, 1.38, "② 事件 Events", "describe Events\nget events -A\n“发生了什么”", "amber");
    arrowRight(s, 4.15, 2.12, 0.28, "", C.accentWarm);
    archBox(s, 4.48, 1.54, 1.62, 1.38, "③ 日志 Logs", "logs --previous\nLogQL 结构化过滤\n“应用说了什么”", "blue");
    arrowRight(s, 6.15, 2.12, 0.28, "", C.primary);
    archBox(s, 6.48, 1.54, 1.48, 1.38, "④ 指标/追踪", "top pod/node\nTempo 瀑布图\n“资源与耗时佐证”", "cyan");
    arrowRight(s, 8.01, 2.12, 0.25, "", C.accent);
    archBox(s, 8.31, 1.54, 1.14, 1.38, "⑤ 根因闭环", "最小修复\n回归验证\n记录复盘", "green");

    card(s, 0.55, 3.24, 8.9, 1.28, C.primary);
    s.addText("高压 10 分钟快速分诊黄金命令组合", {
      x: 0.8, y: 3.36, w: 8.4, h: 0.28,
      fontSize: 12.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText(
      "kubectl get pods -A --field-selector=status.phase!=Running,status.phase!=Succeeded   # 抓所有异常 Pod\n" +
      "kubectl get pods -A --sort-by='.status.containerStatuses[0].restartCount'          # 找高频抖动容器\n" +
      "kubectl get endpointslice -A                                                       # 全量扫描空后端 Service",
      {
        x: 0.8, y: 3.7, w: 8.4, h: 0.72,
        fontSize: 9.2, fontFace: FONT.MONO, color: C.textDark, lineSpacingMultiple: 1.32, margin: 0
      }
    );

    calloutBar(s, "90% 的集群故障在 describe 的 Events 段与 logs --previous 两步之内就能抓出明确线索。", 4.76);
    slideFooter(s, "第 20 章 · 故障排查与可靠性");
  }
};
