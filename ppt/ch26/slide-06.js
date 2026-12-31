// slide-06.js — 26 项官方考点全景映射（域 1–域 3）
"use strict";
const { C, FONT, sectionTitle, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 6, title: "官方考点映射：平台与系统防线" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "官方考点映射（域 1–域 3 · 第 1–13 项）", C.bgLight, "映射表 1/2");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 8.6 };
    const mkNo = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 7.8, color: C.primaryDark, bold: true, align: "center", valign: "middle" });
    const mkDom = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 7.6, color: C.secondary, valign: "middle", align: "center" });
    const mkTxt = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 7.8, color: C.textDark, valign: "middle" });
    const mkRef = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 7.6, color: C.primary, valign: "middle", align: "center" });

    const rows = [
      ["1", "域 1 (15%)", "使用 NetworkPolicy 限制集群级访问", "Ch10", "实验 10 (Lab 2–3)"],
      ["2", "域 1 (15%)", "使用 CIS 基准审查 etcd/kubelet/kubedns/apiserver", "Ch14", "实验 14"],
      ["3", "域 1 (15%)", "正确配置带 TLS 的 Ingress", "Ch10", "实验 10 (Lab 4)"],
      ["4", "域 1 (15%)", "保护节点元数据端点 169.254.169.254 与组件端点", "Ch10 / 14", "实验 10 / 14"],
      ["5", "域 1 (15%)", "部署前校验平台二进制签名与哈希", "Ch03", "实验 03"],
      ["6", "域 2 (15%)", "使用 RBAC 最小化权限暴露面", "Ch12", "实验 12 (Lab 4–5, 7)"],
      ["7", "域 2 (15%)", "审慎使用 ServiceAccount（禁默认自动挂载）", "Ch12", "实验 12 (Lab 3, 5)"],
      ["8", "域 2 (15%)", "限制对 Kubernetes API 的访问与鉴权收敛", "Ch14", "实验 14"],
      ["9", "域 2 (15%)", "升级 Kubernetes 以修复已知漏洞", "Ch18", "实验 18"],
      ["10", "域 3 (10%)", "最小化宿主机操作系统攻击面", "Ch15", "实验 15"],
      ["11", "域 3 (10%)", "使用最小权限身份与访问管理", "Ch12 / 15", "实验 15"],
      ["12", "域 3 (10%)", "最小化宿主机外部网络端口与访问", "Ch15", "实验 15"],
      ["13", "域 3 (10%)", "使用 AppArmor 与 Seccomp 加固内核", "Ch15", "实验 15"],
    ];

    const data = [
      [
        { text: "#", options: hdr },
        { text: "能力域", options: hdr },
        { text: "CNCF 官方考点（Competency）", options: hdr },
        { text: "教材", options: hdr },
        { text: "配套实验", options: hdr },
      ],
      ...rows.map((r, i) => [
        { text: r[0], options: mkNo(i) },
        { text: r[1], options: mkDom(i) },
        { text: r[2], options: mkTxt(i) },
        { text: r[3], options: mkRef(i) },
        { text: r[4], options: mkRef(i) },
      ]),
    ];

    s.addTable(data, {
      fontFace: FONT.SANS, x: 0.55, y: 1.06, w: 8.9, colW: [0.42, 1.15, 4.65, 1.0, 1.68],
      border: { type: "solid", pt: 0.4, color: C.border }, rowH: 0.285,
    });

    s.addText("提示：前三大域合计占 40%（13 项），主要依托 Ch03 / Ch10 / Ch12 / Ch14 / Ch15 / Ch18 与对应实验手册完成。", {
      x: 0.55, y: 5.06, w: 8.9, h: 0.26, fontSize: 9, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
