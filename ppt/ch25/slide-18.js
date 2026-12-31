// slide-18.js — CKA vs CKAD 差异对照与双证通关策略
const { C, FONT, sectionTitle, archBox, arrowRight, arrowLeft, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "compare", index: 18, title: "CKA vs CKAD 差异对照" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "CKA vs CKAD 差异对照与双证策略", C.bgWhite, "双证对比");

    archBox(s, 0.55, 1.08, 2.72, 1.24, "CKA 独有重点（运维）", "kubeadm 升级 · etcd 恢复\n控制面/节点排障 · HA 证书\nGateway API 迁移 · SC 运维", "blue");
    arrowRight(s, 3.30, 1.59, 0.26, "", C.primary);
    archBox(s, 3.59, 1.08, 2.82, 1.24, "共同底座（约 75%–80%）", "核心工作负载 · ConfigMap/Secret\nPV/PVC · Service/DNS/NP\nRBAC/SA · 探针/日志 · Helm/CRD", "green");
    arrowLeft(s, 6.44, 1.59, 0.26, "", C.accentWarm);
    archBox(s, 6.73, 1.08, 2.72, 1.24, "CKAD 独有重点（交付）", "Dockerfile / OCI tar 导出\nAmbassador / Adapter · 蓝绿/金丝雀\nAPI 弃用迁移 · Capabilities · Ingress", "amber");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.2 };
    const celK = { fill: { color: C.bgLight }, fontFace: FONT.SANS, fontSize: 9.8, bold: true, color: C.primaryDark, valign: "middle", align: "center" };
    const celA = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.5, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgLight }, fontFace: FONT.SANS, fontSize: 9.5, color: C.textDark, valign: "middle" };
    const rows = [
      [{ text: "对比维度", options: hdr }, { text: "CKA（集群管理员）", options: hdr }, { text: "CKAD（应用开发者）", options: hdr }],
      [{ text: "共同参数", options: celK }, { text: "120 分钟、15–20 题、66% 及格、2 年有效、PSI 同一白名单", options: celA }, { text: "同左（通常 16–19 题，单题体量略小但节奏更紧）", options: celA }],
      [{ text: "角色视角", options: celK }, { text: "平台 / SRE：搭集群、保稳定、救故障", options: celB }, { text: "开发 / DevOps：打包应用、编排配置、发布暴露", options: celB }],
      [{ text: "答题节奏", options: celK }, { text: "“重排查、防陷落”：大题 8–12 min，卡 5 min 跳过", options: celA }, { text: "“拼手速、零手误”：均 6–7 min，dry-run 决定做完率", options: celA }],
      [{ text: "连考建议", options: celK }, { text: "有运维经验先考 CKA，再花 2–3 周补 6 块增量拿下 CKAD", options: celB }, { text: "开发/零基础可先考 CKAD 练手感，再补 kubeadm/etcd 考 CKA", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 0.55, y: 2.50, w: 8.9, colW: [1.38, 3.76, 3.76],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.42,
    });

    calloutBar(s, "高性价比策略：不必把两本书刷两遍——拿下第一张证书后，定向补齐另一侧的独有重点即可双证通关。", 4.74, C.bgAccent);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
