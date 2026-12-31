// slide-07.js — Drain 异常处理与业务保护（含单副本 PDB 反例）
const { C, FONT, sectionTitle, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "mixed", index: 7, title: "Drain 异常处理与业务保护" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Drain 异常处理与 PDB 业务保护", C.bgWhite, "排障微案例");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 9.3, color: C.primaryDark, bold: true, valign: "middle" });
    const rows = [
      [{ text: "卡住现象 / 安全开关", options: hdr }, { text: "根因 / 精确语义", options: hdr }, { text: "安全处置", options: hdr }],
      [{ text: "cannot delete DaemonSet", options: mkF(0) }, { text: "DaemonSet 每节点必驻留", options: celA }, { text: "加 --ignore-daemonsets（标准动作）", options: celA }],
      [{ text: "cannot delete local storage", options: mkF(1) }, { text: "Pod 挂载了 emptyDir 本地卷", options: celB }, { text: "确认数据可丢后加 --delete-emptydir-data", options: celB }],
      [{ text: "drain 一直等待（PDB 拦）", options: mkF(0) }, { text: "ALLOWED DISRUPTIONS = 0", options: celA }, { text: "先查副本与 PDB；慎用 --disable-eviction", options: celA }],
      [{ text: "--force", options: mkF(1) }, { text: "跳过无控制器裸 Pod 的删除校验", options: celB }, { text: "裸 Pod 删除后不会自动重建，先确认可丢", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.12, w: 8.9, colW: [2.55, 2.9, 3.45],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.44,
    });

    card(s, 0.55, 3.48, 4.35, 1.18, C.danger);
    s.addText("真实反例：单副本锁死 drain", {
      x: 0.8, y: 3.58, w: 3.9, h: 0.28,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0
    });
    s.addText("replicas: 1 却误配 minAvailable: 1 → 永远只剩 0 可驱逐；升级节点卡死超时！修复：单副本禁用 PDB 或先扩容再维护。", {
      x: 0.8, y: 3.88, w: 3.9, h: 0.68,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0
    });

    card(s, 5.1, 3.48, 4.35, 1.18, C.accent);
    s.addText("污点隔离（节点级快速止损）", {
      x: 5.35, y: 3.58, w: 3.9, h: 0.28,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    s.addText("• 故障节点：NoExecute 快速驱逐止损后排查\n• 专用节点：GPU / 高内存打污点防混部\n• 维护前必查：kubectl get pdb -A", {
      x: 5.35, y: 3.88, w: 3.9, h: 0.68,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0
    });

    warnBar(s, "铁律：PDB 卡住时先“查清原因”而不是习惯性加 --disable-eviction 绕开保护。", 4.8);
    slideFooter(s, "第 18 章 · 集群维护与运维");
  }
};
