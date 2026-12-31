// slide-18.js — 新增：节点自动扩缩 Cluster Autoscaler vs Karpenter
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 18, title: "Cluster Autoscaler vs Karpenter" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "节点自动扩缩：Cluster Autoscaler vs Karpenter", C.bgWhite, "弹性治理");
    s.addText("当集群节点全满、新 Pod 因 Insufficient cpu/memory 卡在 Pending 时，由节点级自动扩缩器拉起或回收云主机：", {
      x: 0.55, y: 1.06, w: 8.9, h: 0.34,
      fontSize: 12, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.5, color: C.primaryDark, bold: true, valign: "middle" });
    const rows = [
      [{ text: "对比维度", options: hdr }, { text: "Cluster Autoscaler (CA)", options: hdr }, { text: "Karpenter", options: hdr }],
      [{ text: "调度抽象", options: mkF(0) }, { text: "绑定云厂商预定义节点组（ASG / MIG）", options: celA }, { text: "无节点组：监听 Pending Pod 实时挑选机型", options: celA }],
      [{ text: "机型与 Spot 混部", options: mkF(1) }, { text: "需维护多个规格独立节点组，灵活性低", options: celB }, { text: "NodePool 声明约束，自动匹配最便宜规格", options: celB }],
      [{ text: "扩容速度", options: mkF(0) }, { text: "较慢（经 ASG 扩组 → 注册，约 2–4 分钟）", options: celA }, { text: "快（直调云实例 API，约 40–60 秒就绪）", options: celA }],
      [{ text: "缩容与降本", options: mkF(1) }, { text: "空闲节点回收，碎片整合能力有限", options: celB }, { text: "内置 Consolidation 碎片整合与大换小替换", options: celB }],
      [{ text: "云平台覆盖", options: mkF(0) }, { text: "AWS / GCP / Azure / 阿里云 / 华为云全覆盖", options: celA }, { text: "源自 AWS EKS，已逐步支持 AKS / OCI 等", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.5, w: 8.9, colW: [1.75, 3.55, 3.6],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.52,
    });

    calloutBar(s, "选型建议：多云通用托管集群选 CA（成熟稳健）；AWS / 突发弹性 / Spot 降本 / GPU 混部优先评估 Karpenter。", 4.76);
    slideFooter(s, "第 14 章 · 集群维护与运维");
  }
};
