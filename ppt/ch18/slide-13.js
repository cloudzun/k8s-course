// slide-13.js — etcd 备份策略四要素
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 13, title: "etcd 备份策略四要素" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "etcd 备份策略：不只是“存个快照”", C.bgLight, "灾备基线");
    s.addText("快照命令只是手段，生产级备份必须明确四个策略决策维度：", {
      x: 0.6, y: 1.08, w: 8.8, h: 0.34,
      fontSize: 12.5, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 12 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 11, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 11, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 12, color: C.primaryDark, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "决策维度", options: hdr }, { text: "生产建议", options: hdr }, { text: "设计依据", options: hdr }],
      [{ text: "频率", options: mkF(0) }, { text: "每小时~每日定时 + 每次重大变更前手动快照", options: celA }, { text: "控制 RPO（允许丢失的最大时间窗口）", options: celA }],
      [{ text: "保留", options: mkF(1) }, { text: "本地滚动保留 7 天 + 对象存储归档 30 天 / 月度", options: celB }, { text: "防磁盘打满，应对“数日后才发现误删”", options: celB }],
      [{ text: "存放", options: mkF(0) }, { text: "异地独立对象存储（S3 / OSS / MinIO）", options: celA }, { text: "防止主机/机房故障导致快照陪葬", options: celA }],
      [{ text: "加密", options: mkF(1) }, { text: "KMS / AES 加密存储 + 最小访问权限", options: celB }, { text: "快照内含 Secret（未开静态加密时为明文）", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.6, y: 1.56, w: 8.8, colW: [1.4, 4.3, 3.1],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.62,
    });
    calloutBar(s, "关键边界：etcd 快照只保护“集群元数据”（对象定义），不保护 PV 中的业务文件或数据库行数据！", 4.65);
    slideFooter(s, "第 14 章 · 集群维护与运维");
  }
};
