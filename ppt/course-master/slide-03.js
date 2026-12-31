// slide-03.js — 课程目录 2/2（v4.0 模块五–八 · Ch 14–26）
const { C, SHAPE, FONT, sectionTitle, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "toc", index: 3, title: "课程目录（模块五至八）" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "课程目录（下）：模块五至八", C.bgLight, "Ch 14–26");
    const items = [
      ["14", "集群安全加固与 CIS 合规", "CKA · CKS", "实验 14 · KMS v2 / kube-bench", C.danger],
      ["15", "OS、内核加固与微服务隔离", "CKS", "实验 15 · AppArmor / gVisor", C.danger],
      ["16", "容器与软件供应链安全", "CKS · CKAD", "实验 16 · Trivy / SBOM / Cosign", C.danger],
      ["17", "运行时威胁检测与应急取证", "CKS", "实验 17 · Falco / strace / Audit", C.danger],
      ["18", "集群运维、升级与 API 弃用迁移", "CKA · CKAD · CKS", "实验 18 · etcd / v1.37→v1.38", C.primary],
      ["19", "可观测性：监控、日志与事件", "Core · CKA · CKAD", "实验 19（可选）· OTel + LGTM", C.primary],
      ["20", "故障排查与可靠性工程", "Core · CKA · CKAD", "实验 20 · CKA 域 5（30%）", C.primary],
      ["21", "Helm v4 与 Kustomize", "Core · CKA · CKAD", "实验 21 · OCI Chart / Overlay", C.accent],
      ["22", "平台扩展（CRD / Operator）与 GitOps", "Core · CKA · CKAD", "实验 22 · CRD / Argo CD", C.accent],
      ["23", "综合实战：安全合规企业级发布", "Core·CKA·CKAD·CKS", "实验 23 · WordPress + 安全验收", C.accentWarm],
      ["24", "【选修】AI 算力与异构调度", "选修 · AI", "实验 24（可选）· DRA / Gang", C.secondary],
      ["25", "CKA & CKAD 双证考试指南", "CKA · CKAD", "考场冲刺 · 白名单 / 速写卡", C.cyan],
      ["26", "CKS 安全专家考试指南与攻防速查", "CKS", "安全冲刺 · 6 大域 26 项考点", C.danger],
    ];
    items.forEach((it, i) => {
      const y = 1.02 + i * 0.32;
      const bg = i % 2 ? C.bgLight : C.bgWhite;
      s.addShape(SHAPE.ROUND_RECT, {
        x: 0.55, y, w: 8.9, h: 0.28, rectRadius: 0.03,
        fill: { color: bg }, line: { color: C.borderLight, width: 0.45 },
      });
      s.addShape(SHAPE.RECT, {
        x: 0.55, y: y + 0.025, w: 0.05, h: 0.23,
        fill: { color: it[4] },
      });
      s.addText(it[0], {
        x: 0.68, y, w: 0.36, h: 0.28,
        fontSize: 9.8, fontFace: FONT.MONO, bold: true, color: it[4], valign: "middle", margin: 0,
      });
      s.addText("第 " + it[0] + " 章  " + it[1], {
        x: 1.04, y, w: 4.18, h: 0.28,
        fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: C.textDark, valign: "middle", margin: 0,
      });
      s.addText(it[2], {
        x: 5.24, y, w: 1.72, h: 0.28,
        fontSize: 8.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", valign: "middle", margin: 0,
      });
      s.addText(it[3], {
        x: 6.98, y, w: 2.36, h: 0.28,
        fontSize: 8.9, fontFace: FONT.SANS, color: C.textMid, align: "right", valign: "middle", margin: 0,
      });
    });
    slideFooter(s, "Kubernetes 容器云原生实战课程 v4.0 · 目录 2/2（五 CKS 进阶｜六 运维排障｜七 扩展交付｜八 综合与三证冲刺）");
  }
};
