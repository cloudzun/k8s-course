// slide-18.js — SRE 运营规范：SLO / Error Budget 与无指责复盘
const { C, FONT, sectionTitle, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "mixed", index: 18, title: "SRE SLO / Error Budget 与复盘" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "SRE 规范：SLO / Error Budget 与无指责复盘", C.bgLight, "可靠性制度化");

    // 顶部：月度错误预算对照表
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.5 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, align: "center", valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, align: "center", valign: "middle" };
    const rows = [
      [{ text: "SLO 可用性目标", options: hdr }, { text: "每年允许不可用", options: hdr }, { text: "每月 (30 天) Error Budget", options: hdr }, { text: "典型业务等级", options: hdr }],
      [{ text: "99%（2 个 9）", options: celA }, { text: "87.6 小时", options: celA }, { text: "7.2 小时", options: celA }, { text: "内部测试 / 非关键报表", options: celA }],
      [{ text: "99.9%（3 个 9）", options: celB }, { text: "8.76 小时", options: celB }, { text: "43.2 分钟", options: celB }, { text: "企业内部核心工具 / 中台", options: celB }],
      [{ text: "99.95%", options: celA }, { text: "4.38 小时", options: celA }, { text: "21.6 分钟", options: celA }, { text: "电商主站 / 核心微服务", options: celA }],
      [{ text: "99.99%（4 个 9）", options: celB }, { text: "52.6 分钟", options: celB }, { text: "4.3 分钟", options: celB }, { text: "金融支付 / 基础设施底座", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.1, w: 8.9, colW: [2.05, 1.9, 2.3, 2.65],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.36,
    });

    // 左卡：Burn Rate 多窗口告警
    card(s, 0.55, 3.06, 4.35, 1.54, C.danger);
    s.addText("Burn Rate 多窗口告警（精准降噪）", {
      x: 0.8, y: 3.16, w: 3.9, h: 0.28,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0
    });
    s.addText(
      "• 1h 烧掉月预算 2% (14.4×) 且近 5m 持续 → P0 电话\n" +
      "• 6h 烧掉月预算 5% (6×) 且近 30m 持续 → P0 告警\n" +
      "• 3d 烧掉月预算 10% (1×) → P1 白天工单处理\n\n" +
      "预算耗尽 → 冻结非紧急发版，全员聚焦稳定性。",
      { x: 0.8, y: 3.48, w: 3.9, h: 1.02, fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.24, margin: 0 }
    );

    // 右卡：Blameless Post-mortem
    card(s, 5.1, 3.06, 4.35, 1.54, C.accent);
    s.addText("无指责故障复盘（Blameless Post-mortem）", {
      x: 5.35, y: 3.16, w: 3.9, h: 0.28,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    s.addText(
      "六要素模板：① 事件概要 ② 精确时间线 ③ 5 Whys 根因 ④ 影响与预算消耗 ⑤ 改进项（Owner + Deadline）⑥ 经验教训。\n\n" +
      "原则：对事不对人；72 小时内完成初稿并闭环追踪。",
      { x: 5.35, y: 3.48, w: 3.9, h: 1.02, fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.24, margin: 0 }
    );

    calloutBar(s, "SLI（事实指标）→ SLO（内部目标）→ SLA（对外合同）：用 Error Budget 量化平衡发布速度与稳定性。", 4.76);
    slideFooter(s, "第 20 章 · 故障排查与可靠性");
  }
};
