// slide-09.js — 访问模式与回收策略（补齐 ReadWriteOncePod）
const { C, FONT, sectionTitle, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 9, title: "访问模式与回收策略" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "访问模式 · 回收策略", C.bgWhite, "CKA 必考");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 9.8, color: C.primary, bold: true, valign: "middle" });
    s.addText("四大访问模式（Access Modes）：底层存储的能力约束", {
      x: 0.55, y: 1.08, w: 4.55, h: 0.3,
      fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0
    });
    s.addText("三大回收策略（Reclaim Policy）：PVC 删除后的处理", {
      x: 5.3, y: 1.08, w: 4.15, h: 0.3,
      fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0
    });
    s.addTable([
      [{ text: "访问模式", options: hdr }, { text: "语义与典型存储", options: hdr }],
      [{ text: "ReadWriteOnce\n(RWO)", options: mkF(0) }, { text: "单节点读写（同节点多 Pod 可挂）；云盘 / local-path", options: celA }],
      [{ text: "ReadOnlyMany\n(ROX)", options: mkF(1) }, { text: "多节点只读；NFS / CephFS / 只读快照", options: celB }],
      [{ text: "ReadWriteMany\n(RWX)", options: mkF(0) }, { text: "多节点读写；NFS / CephFS / 云文件存储", options: celA }],
      [{ text: "ReadWriteOncePod\n(RWOP · GA)", options: mkF(1) }, { text: "全集群严格单 Pod 读写（CSI 专属，数据库防争写）", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.44, w: 4.55, colW: [1.65, 2.9],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.62
    });
    s.addTable([
      [{ text: "策略", options: hdr }, { text: "行为与适用场景", options: hdr }],
      [{ text: "Retain\n（保留）", options: mkF(0) }, { text: "PV 变为 Released，底层盘与数据保留；管理员手动清理后复用（生产库首选）", options: celA }],
      [{ text: "Delete\n（删除）", options: mkF(1) }, { text: "自动删除 PV 并销毁底层盘或目录（动态供应常见，误删即丢数据）", options: celB }],
      [{ text: "Recycle\n（已废弃）", options: mkF(0) }, { text: "旧版 rm -rf 清理后复用，已淘汰禁用，应使用动态供应", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 5.3, y: 1.44, w: 4.15, colW: [1.15, 3.0],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.78
    });
    calloutBar(s, "核心认知：访问模式是底层协议/硬件约束——hostPath 仅 RWO；共享多副本必须选 RWX；数据库强独占优先 RWOP + Retain。", 4.78);
  }
};
