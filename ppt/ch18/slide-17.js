// slide-17.js — HA/DR 灾备等级与 Velero 应用级灾备架构
const { C, FONT, sectionTitle, archBox, arrowRight, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "mixed", index: 17, title: "高可用灾备与 Velero 架构" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "HA/DR 灾备等级与 Velero 应用级灾备", C.bgLight, "L1-L4 矩阵");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.5, color: C.primaryDark, bold: true, align: "center", valign: "middle" });
    const rows = [
      [{ text: "灾备等级", options: hdr }, { text: "RTO", options: hdr }, { text: "RPO", options: hdr }, { text: "核心实现方案", options: hdr }],
      [{ text: "L1 基础", options: mkF(0) }, { text: "< 4h", options: celA }, { text: "< 24h", options: celA }, { text: "etcd 定时快照 + 异地对象存储", options: celA }],
      [{ text: "L2 标准", options: mkF(1) }, { text: "< 1h", options: celB }, { text: "< 1h", options: celB }, { text: "etcd 快照 + PV 快照 + Velero 应用级备份", options: celB }],
      [{ text: "L3 高级", options: mkF(0) }, { text: "< 15min", options: celA }, { text: "≈ 0", options: celA }, { text: "多集群主备 + 数据同步 + DNS 切换", options: celA }],
      [{ text: "L4 双活", options: mkF(1) }, { text: "≈ 0", options: celB }, { text: "0", options: celB }, { text: "跨 AZ / 多地域双活 + 全局负载均衡", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.1, w: 8.9, colW: [1.45, 1.15, 1.15, 5.15],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.4,
    });

    s.addText("Velero 应用级灾备架构（补齐 etcd 快照不保业务数据的盲区）：", {
      x: 0.55, y: 3.2, w: 8.9, h: 0.28,
      fontSize: 11.5, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    archBox(s, 0.55, 3.55, 2.05, 1.0, "源集群资源", "YAML 对象定义\n+ PVC 持久卷数据", "blue");
    arrowRight(s, 2.66, 3.94, 0.32, "Backup", C.primary);
    archBox(s, 3.04, 3.55, 1.9, 1.0, "Velero 控制器", "按 Namespace/标签\n编排快照与校验", "cyan");
    arrowRight(s, 5.0, 3.94, 0.32, "上传", C.accentWarm);
    archBox(s, 5.38, 3.55, 1.9, 1.0, "对象存储 / 快照", "S3 / OSS / MinIO\n+ CSI VolumeSnapshot", "amber");
    arrowRight(s, 7.34, 3.94, 0.32, "Restore", C.accent);
    archBox(s, 7.72, 3.55, 1.73, 1.0, "灾备 / 新集群", "整应用拉起\n跨集群无缝迁移", "green");

    calloutBar(s, "决策分工：etcd 快照保“集群本身（元数据）”，Velero 保“业务应用（对象 + PV 数据）”——L2+ 生产标配双保险。", 4.76);
    slideFooter(s, "第 18 章 · 集群维护与运维");
  }
};
