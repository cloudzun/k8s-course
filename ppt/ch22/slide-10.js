// slide-10.js — Operator 成熟度模型（Level 1–5）与 Helm 分工
const { C, FONT, sectionTitle, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 10, title: "Operator 成熟度与 Helm 分工" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Operator 成熟度（Level 1–5）与 Helm 分工", C.bgWhite, "生态全景");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.0 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.2, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.2, color: C.textDark, valign: "middle" };
    const mkL = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.4, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "等级", options: hdr }, { text: "名称", options: hdr }, { text: "核心能力", options: hdr }, { text: "典型代表", options: hdr }],
      [{ text: "Level 1", options: mkL(0) }, { text: "基础安装", options: celA }, { text: "自动化部署应用资源清单", options: celA }, { text: "Helm 也能轻松胜任", options: celA }],
      [{ text: "Level 2", options: mkL(1) }, { text: "无缝升级", options: celB }, { text: "自动编排补丁与小版本升级", options: celB }, { text: "Helm + Hook / 简单 Operator", options: celB }],
      [{ text: "Level 3", options: mkL(0) }, { text: "全生命周期", options: celA }, { text: "应用级备份、故障恢复与主从切换", options: celA }, { text: "MySQL / CloudNativePG Operator", options: celA }],
      [{ text: "Level 4", options: mkL(1) }, { text: "深度洞察", options: celB }, { text: "自动暴露指标、告警规则与健康诊断", options: celB }, { text: "Prometheus Operator", options: celB }],
      [{ text: "Level 5", options: mkL(0) }, { text: "自动驾驶", options: celA }, { text: "自动扩缩、参数调优、异常自愈", options: celA }, { text: "云托管数据库 / 平台 Operator", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.08, w: 8.9, colW: [0.95, 1.35, 3.65, 2.95],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.41
    });

    // 下左：Helm vs Operator 分工
    card(s, 0.55, 3.66, 4.35, 1.48, C.accent);
    s.addText("黄金搭档：Helm vs Operator", {
      x: 0.72, y: 3.76, w: 4.0, h: 0.25,
      fontSize: 11.0, fontFace: FONT.SANS, bold: true, color: "065F46", margin: 0
    });
    s.addText("• Helm（部署态）：解决“怎么装上去和升级版本”，模板渲染执行完即退出。\n• Operator（运行态）：解决“装上去后怎么 7×24h 自我运维”，常驻控制循环。\n• 最佳实践：先用 Helm 安装 Operator 控制器，再提交 CR 驱动自治运维。", {
      x: 0.72, y: 4.06, w: 4.0, h: 0.98,
      fontSize: 9.4, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.3, margin: 0
    });

    // 下右：生态 Operator 速查
    card(s, 5.1, 3.66, 4.35, 1.48, C.primary);
    s.addText("生产五大高频生态 Operator", {
      x: 5.28, y: 3.76, w: 4.0, h: 0.25,
      fontSize: 11.0, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText("• Envoy Gateway：Gateway / HTTPRoute → 下发 Envoy 路由\n• cert-manager：Certificate → 自动签发与到期续期\n• Prometheus Operator：ServiceMonitor → 热加载采集\n• External Secrets：ExternalSecret → 从 KMS 同步密钥\n• CloudNativePG / MySQL：Cluster / Backup → 主从备份", {
      x: 5.28, y: 4.06, w: 4.0, h: 1.0,
      fontSize: 8.9, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0
    });

    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
