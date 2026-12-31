// slide-04.js — 运维的四大对象（表格）
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 4, title: "运维的四大对象" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "运维思维：从“命令”到“流程”", C.bgWhite, "受控变更");
    s.addText("前 13 章的每个机制（drain / 备份 / 证书）在运维中都不是孤立命令，而是标准流程的一部分：", {
      x: 0.6, y: 1.08, w: 8.8, h: 0.36,
      fontSize: 12.5, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 12 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 11.5, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 11.5, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 12, color: C.primaryDark, bold: true, align: "center", valign: "middle" });
    const rows = [
      [{ text: "运维对象", options: hdr }, { text: "例行动作", options: hdr }, { text: "机制来源", options: hdr }],
      [{ text: "节点", options: mkF(0) }, { text: "维护窗口（cordon / drain / uncordon）、污点隔离", options: celA }, { text: "第 6 章、本章", options: celA }],
      [{ text: "控制面", options: mkF(1) }, { text: "证书续期、HA 冗余、etcd 快照", options: celB }, { text: "第 14 章、本章", options: celB }],
      [{ text: "数据", options: mkF(0) }, { text: "备份四要素、Velero 灾备、恢复演练", options: celA }, { text: "第 11 章、本章", options: celA }],
      [{ text: "版本", options: mkF(1) }, { text: "v1.37 → v1.38 升级、Addons 核对、回滚预案", options: celB }, { text: "本章", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.6, y: 1.62, w: 8.8, colW: [1.6, 5.2, 2.0],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.54,
    });
    calloutBar(s, "运维铁律：先备份再动集群（升级 / 维护 / 恢复前），先演练再上生产——流程的价值在于“出事时有预案”。", 4.65);
    slideFooter(s, "第 18 章 · 集群维护与运维");
  }
};
