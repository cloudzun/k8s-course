// slide-15.js — PVC 在线扩容与 VolumeSnapshot（同步 v1.38 教材）
const { C, FONT, sectionTitle, card, codeBlock, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "cards", index: 15, title: "在线扩容与 VolumeSnapshot" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "PVC 在线扩容与 VolumeSnapshot", C.bgLight, "生产运维");

    // 左卡：两阶段在线扩容
    card(s, 0.55, 1.08, 4.35, 3.52, C.primary);
    s.addText("PVC 两阶段在线扩容（Volume Expansion）", {
      x: 0.8, y: 1.18, w: 3.9, h: 0.32,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText("前提：StorageClass 开启 allowVolumeExpansion: true\n① 控制面：external-resizer 扩底层云盘/块设备\n    → 状态出现 FileSystemResizePending\n② 节点面：kubelet 调 CSI Node 执行 resize2fs / xfs_growfs\n    → 绝大多数现代云盘零中断、无需重启 Pod\n边界：只能扩容、严禁缩容（防破坏文件系统）\n进阶：VolumeAttributesClass（GA）支持在线调优 IOPS", {
      x: 0.8, y: 1.54, w: 3.9, h: 2.02,
      fontSize: 9.7, fontFace: FONT.SANS, color: C.textDark, lineSpacingMultiple: 1.28, margin: 0
    });
    codeBlock(s, 0.78, 3.64, 3.92, 0.82,
`kubectl patch pvc mysqldata \\
  -p '{"spec":{"resources":{"requests":{"storage":"10Gi"}}}}'
kubectl get pvc mysqldata -w`, 8.8);

    // 右卡：VolumeSnapshot 三对象对称模型 + 恢复
    card(s, 5.1, 1.08, 4.35, 3.52, C.accent);
    s.addText("VolumeSnapshot（snapshot.storage.k8s.io/v1）", {
      x: 5.35, y: 1.18, w: 3.9, h: 0.32,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    const hdr = { bold: true, color: C.textLight, fill: { color: C.accent }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.MONO, fontSize: 8.4, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle" };
    s.addTable([
      [{ text: "快照对象", options: hdr }, { text: "类比", options: hdr }, { text: "职责", options: hdr }],
      [{ text: "VolumeSnapshotClass", options: celA }, { text: "SC", options: celB }, { text: "声明 driver 与 Retain/Delete", options: celB }],
      [{ text: "VolumeSnapshot", options: celA }, { text: "PVC", options: celB }, { text: "用户发起的快照请求（NS 级）", options: celB }],
      [{ text: "VolumeSnapshotContent", options: celA }, { text: "PV", options: celB }, { text: "底层物理快照元数据（集群级）", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 5.32, y: 1.56, w: 3.92, colW: [1.58, 0.56, 1.78],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.38
    });
    s.addText("恢复/克隆：新建 PVC 指定 dataSource 指向快照（≥ 原容量）", {
      x: 5.32, y: 3.16, w: 3.92, h: 0.24,
      fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: C.textBody, margin: 0
    });
    codeBlock(s, 5.32, 3.44, 3.92, 1.02,
`dataSource:
  name: mysqldata-snap-20261228
  kind: VolumeSnapshot
  apiGroup: snapshot.storage.k8s.io
# 注：local-path 默认不支持快照`, 9);

    calloutBar(s, "灾备互补：etcd 快照保“集群资源状态（YAML）”，VolumeSnapshot 保“应用业务数据”；Velero 灾备将两者结合使用。", 4.78);
  }
};
