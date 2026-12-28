// slide-16.js — 驱逐可靠性：PDB 数学计算与边界
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 16, title: "PDB 数学计算与边界" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "驱逐可靠性：PDB 数学计算与自愿中断边界", C.bgLight, "高频易错点");
    s.addText("公式：ALLOWED DISRUPTIONS = 当前健康副本数 (currentHealthy) − 期望最少可用 (desiredHealthy)   |   百分比均向上取整", {
      x: 0.55, y: 1.04, w: 8.9, h: 0.32,
      fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.5 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, align: "center", valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, align: "center", valign: "middle" };
    const celErr = { fill: { color: C.bgDanger }, fontFace: FONT.SANS, fontSize: 9.8, color: C.danger, bold: true, align: "center", valign: "middle" };
    const rows = [
      [{ text: "目标 replicas", options: hdr }, { text: "PDB 配置", options: hdr }, { text: "desiredHealthy 计算", options: hdr }, { text: "允许驱逐", options: hdr }, { text: "风险评估", options: hdr }],
      [{ text: "1", options: celErr }, { text: "minAvailable: 1", options: celErr }, { text: "1", options: celErr }, { text: "0", options: celErr }, { text: "危险！永久锁死 drain", options: celErr }],
      [{ text: "3", options: celB }, { text: "minAvailable: 2", options: celB }, { text: "2", options: celB }, { text: "1", options: celB }, { text: "合理：允许逐台迁移", options: celB }],
      [{ text: "4", options: celA }, { text: "minAvailable: 70%", options: celA }, { text: "ceil(4×0.7) = 3", options: celA }, { text: "1", options: celA }, { text: "合理：至少保 3 健康", options: celA }],
      [{ text: "4", options: celB }, { text: "maxUnavailable: 1", options: celB }, { text: "4 − 1 = 3", options: celB }, { text: "1", options: celB }, { text: "推荐：语义最直观", options: celB }],
      [{ text: "5", options: celA }, { text: "maxUnavailable: 25%", options: celA }, { text: "5 − ceil(5×0.25) = 3", options: celA }, { text: "2", options: celA }, { text: "允许同时驱逐 2 个", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.44, w: 8.9, colW: [1.3, 2.05, 2.15, 1.05, 2.35],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.36,
    });

    codeBlock(s, 0.55, 3.74, 8.9, 0.9,
      "apiVersion: policy/v1\n" +
      "kind: PodDisruptionBudget\n" +
      "metadata: { name: order-api-pdb, namespace: prod }\n" +
      "spec: { maxUnavailable: 1, selector: { matchLabels: { app: order-api } } }   # 维护前必查 kubectl get pdb -A",
      9.2
    );

    warnBar(s, "关键边界：PDB 只保护“自愿中断”（drain / 升级 / 缩容），物理断电 / OOMKilled 等非自愿中断靠多副本 + 跨 AZ。", 4.78);
    slideFooter(s, "第 16 章 · 故障排查与可靠性");
  }
};
