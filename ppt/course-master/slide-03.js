// slide-03.js — 课程目录 2/2（v3.0 现代云原生母版）
const { C, SHAPE, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "toc", index: 3, title: "课程目录（安全、运维与综合）" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "课程目录（第二部分：安全、运维与综合）", C.bgLight, "Ch 11–19");
    const items = [
      ["11", "认证与授权", "实验 09 · RBAC / OIDC / Token"],
      ["12", "准入与容器安全", "实验 09 · CEL 准入 / PSA v1.38"],
      ["13", "集群安全加固", "实验 09 · KMS v2 / 审计 / CIS"],
      ["14", "集群维护与运维", "实验 12 · v1.37→v1.38 / etcd"],
      ["15", "可观测性：监控、日志与事件", "实验 05 / 14 · OTel + Prom + Loki"],
      ["16", "故障排查与可靠性", "实验 10 · CKA 域 5（30%）"],
      ["17", "Helm v4 与 Kustomize", "实验 13 · OCI / GitOps 闭环"],
      ["18", "综合实战：WordPress 全流程", "实验 11 · Gateway API / Operator"],
      ["19", "新版 CKA 考试指南", "全书重刷 · PSI 白名单 / kuberc"],
    ];
    items.forEach((it, i) => {
      const y = 1.08 + i * 0.4;
      const bg = i % 2 ? C.bgLight : C.bgWhite;
      s.addShape(SHAPE.ROUND_RECT, {
        x: 0.6, y, w: 8.8, h: 0.35, rectRadius: 0.04,
        fill: { color: bg }, line: { color: C.borderLight, width: 0.5 },
      });
      s.addShape(SHAPE.RECT, {
        x: 0.6, y: y + 0.03, w: 0.055, h: 0.29,
        fill: { color: i >= 6 ? C.accent : C.primary },
      });
      s.addText(it[0], {
        x: 0.78, y, w: 0.52, h: 0.35,
        fontSize: 11, fontFace: FONT.MONO, bold: true, color: C.primary, valign: "middle", margin: 0,
      });
      s.addText("第 " + it[0] + " 章  " + it[1], {
        x: 1.32, y, w: 4.15, h: 0.35,
        fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.textDark, valign: "middle", margin: 0,
      });
      s.addText(it[2], {
        x: 5.55, y, w: 3.68, h: 0.35,
        fontSize: 10.5, fontFace: FONT.SANS, color: C.textMid, align: "right", valign: "middle", margin: 0,
      });
    });
    calloutBar(s, "实验手册：实验 01–14（共 98 个 Lab：必做 67 / 推荐 23 / 可选·进阶 8），全链路对齐 K8s v1.38。", 4.78, C.bgBlue);
    slideFooter(s, "Kubernetes 容器云原生实战课程 v3.0 · 课程目录 2/2");
  }
};
