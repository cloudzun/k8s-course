// slide-07.js — 26 项官方考点全景映射（域 4–域 6）
"use strict";
const { C, FONT, sectionTitle, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 7, title: "官方考点映射：主战场三大域" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "官方考点映射（域 4–域 6 · 第 14–26 项）", C.bgWhite, "映射表 2/2");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.accentWarm }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 8.6 };
    const mkNo = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 7.8, color: "92400E", bold: true, align: "center", valign: "middle" });
    const mkDom = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 7.6, color: C.secondary, valign: "middle", align: "center" });
    const mkTxt = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 7.8, color: C.textDark, valign: "middle" });
    const mkRef = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 7.6, color: C.primary, valign: "middle", align: "center" });

    const rows = [
      ["14", "域 4 (20%)", "使用合适的 Pod Security Standards（PSA）", "Ch13", "实验 13 (Lab 2–3)"],
      ["15", "域 4 (20%)", "安全管理 Kubernetes Secrets 与 etcd 静态加密", "Ch08 / 14", "实验 08 / 14 (Lab 1)"],
      ["16", "域 4 (20%)", "实现隔离技术：多租户、gVisor RuntimeClass", "Ch15", "实验 15"],
      ["17", "域 4 (20%)", "Pod-to-Pod 传输加密：Istio / Cilium / WireGuard", "Ch15", "实验 15"],
      ["18", "域 5 (20%)", "精简基础镜像体积与多阶段非 root 构建", "Ch01 / 16", "实验 01 / 16"],
      ["19", "域 5 (20%)", "理解供应链：SBOM、CI/CD 与制品仓库", "Ch16", "实验 16"],
      ["20", "域 5 (20%)", "保护供应链：ImagePolicyWebhook 与 Cosign 验签", "Ch16", "实验 16"],
      ["21", "域 5 (20%)", "静态分析：Kubesec / KubeLinter / Trivy", "Ch16", "实验 16"],
      ["22", "域 6 (20%)", "行为分析检测恶意活动（Falco）", "Ch17", "实验 17"],
      ["23", "域 6 (20%)", "检测基础设施、应用、网络、数据与工作负载威胁", "Ch17", "实验 17"],
      ["24", "域 6 (20%)", "调查攻击阶段与定位恶意进程 / 主体", "Ch17", "实验 17"],
      ["25", "域 6 (20%)", "确保容器运行时不可变性（readOnlyRootFilesystem）", "Ch13 / 17", "实验 13 / 17"],
      ["26", "域 6 (20%)", "使用 Audit 日志监控与溯源 API 访问", "Ch14 / 17", "实验 14 / 17"],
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

    s.addText("综合验收：完成全部安全模块后，结合 Ch23 与实验 23 做一次镜像 → 网络 → RBAC → PSA → 审计的端到端验收。", {
      x: 0.55, y: 5.06, w: 8.9, h: 0.26, fontSize: 9, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
