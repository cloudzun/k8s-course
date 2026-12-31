// slide-16.js — etcd Raft 共识：为什么必须是奇数节点
const { C, FONT, sectionTitle, bigCallout, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 16, title: "etcd Raft 奇数节点" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "etcd Raft：为什么必须是奇数节点", C.bgWhite, "CKA 必考");
    s.addText("etcd 使用 Raft 共识算法：每次写入都必须获得多数派（超过一半节点）确认才能提交：", {
      x: 0.6, y: 1.08, w: 8.8, h: 0.34,
      fontSize: 12.5, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.5 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 11, color: C.textDark, align: "center", valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 11, color: C.textDark, align: "center", valign: "middle" };
    const celWarn = { fill: { color: C.bgDanger }, fontFace: FONT.SANS, fontSize: 11, color: C.danger, bold: true, align: "center", valign: "middle" };
    const rows = [
      [{ text: "节点总数 (N)", options: hdr }, { text: "多数派阈值", options: hdr }, { text: "最多容忍故障", options: hdr }, { text: "结论与建议", options: hdr }],
      [{ text: "1 节点", options: celA }, { text: "1", options: celA }, { text: "0 台", options: celA }, { text: "单点故障，仅限实验学习", options: celA }],
      [{ text: "3 节点", options: celB }, { text: "2 (2/3)", options: celB }, { text: "1 台", options: celB }, { text: "生产默认推荐，性价比最优", options: celB }],
      [{ text: "4 节点（偶数）", options: celWarn }, { text: "3 (3/4)", options: celWarn }, { text: "1 台", options: celWarn }, { text: "反例！多花钱却没提升容错数", options: celWarn }],
      [{ text: "5 节点", options: celB }, { text: "3 (3/5)", options: celB }, { text: "2 台", options: celB }, { text: "大型集群跨 3/5 AZ 高容错", options: celB }],
      [{ text: "7 节点", options: celA }, { text: "4 (4/7)", options: celA }, { text: "3 台", options: celA }, { text: "极少使用，写延迟明显升高", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.6, y: 1.54, w: 8.8, colW: [1.9, 1.6, 1.7, 3.6],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.44,
    });
    bigCallout(s, "公式记忆：N 个节点容忍故障数 = floor((N - 1) / 2)。\n3 节点与 4 节点容错数都是 1 台，且偶数节点更容易脑裂/失去多数派——所以永远选 3 / 5 / 7！", 4.35, 0.88);
    slideFooter(s, "第 18 章 · 集群维护与运维");
  }
};
