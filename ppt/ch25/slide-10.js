// slide-10.js — 域 4 存储（10%）· 域 5 故障排查（30%）
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 10, title: "域 4 与域 5 考点" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "域 4 存储（10%） · 域 5 故障排查（30% · 最高权重）", C.bgLight, "决胜盘");
    const mkT = (t, x, c) => s.addText(t, { x, y: 1.04, w: 4.35, h: 0.28, fontSize: 12, fontFace: FONT.SANS, bold: true, color: c, margin: 0 });
    mkT("域 4：存储（10%）", 0.55, C.primaryDark);
    mkT("域 5：故障排查（30%）", 5.1, C.danger);
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.6 };
    const mF = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" });
    const mL = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.MONO, fontSize: 9, color: C.accent, valign: "middle" });
    const rowsL = [
      [{ text: "高频考点 / 核心机制", options: hdr }, { text: "章 / 实验", options: hdr }],
      [{ text: "PV/PVC 静态绑定：容量/模式匹配、storageClassName: \"\"", options: mF(0) }, { text: "Ch10/Lab08", options: mL(0) }],
      [{ text: "StorageClass：provisioner、默认类、WaitForFirstConsumer", options: mF(1) }, { text: "Ch10/Lab08", options: mL(1) }],
      [{ text: "快照与扩容：VolumeSnapshot、allowVolumeExpansion", options: mF(2) }, { text: "Ch10/Lab08", options: mL(2) }],
      [{ text: "卷边界：emptyDir / hostPath vs CSI / RWX 共享存储", options: mF(3) }, { text: "Ch10/Lab08", options: mL(3) }],
    ];
    const rowsR = [
      [{ text: "高频考点 / 排障工具", options: hdr }, { text: "章 / 实验", options: hdr }],
      [{ text: "三板斧：describe / logs --previous / events --sort-by", options: mF(0) }, { text: "Ch15–16/Lab10", options: mL(0) }],
      [{ text: "临时调试：kubectl debug 临时容器排查 distroless", options: mF(1) }, { text: "Ch16/Lab10", options: mL(1) }],
      [{ text: "控制面/节点：NotReady 查 kubelet/containerd/CNI 日志", options: mF(2) }, { text: "Ch16/Lab10", options: mL(2) }],
      [{ text: "网络/存储：EndpointSlice/CoreDNS/Gateway/PVC Pending", options: mF(3) }, { text: "Ch16/Lab10", options: mL(3) }],
    ];
    s.addTable(rowsL, { fontFace: FONT.SANS, x: 0.55, y: 1.38, w: 4.35, colW: [3.3, 1.05], border: { type: "solid", pt: 0.5, color: C.border }, rowH: [0.36, 0.66, 0.66, 0.66, 0.66] });
    s.addTable(rowsR, { fontFace: FONT.SANS, x: 5.1, y: 1.38, w: 4.35, colW: [3.3, 1.05], border: { type: "solid", pt: 0.5, color: C.border }, rowH: [0.36, 0.66, 0.66, 0.66, 0.66] });
    calloutBar(s, "备考重心：域 5（30%）+ 域 1（25%）= 55%——实验 20（排障）与实验 03/18（装集群/etcd）务必刷熟！", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
