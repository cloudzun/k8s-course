// slide-05.js — CKS 六大能力域权重全景
"use strict";
const { C, SHAPE, FONT, sectionTitle, archBox, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 5, title: "CKS 六大能力域权重全景" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "CKS 六大能力域权重全景（26 项考点）", C.bgWhite, "权重重心");

    // 左侧：平台与系统防线（40%）
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.08, w: 4.3, h: 3.46,
      rectRadius: 0.08, fill: { color: "EFF6FF" }, line: { color: C.primary, width: 1.25 },
    });
    s.addText("平台与系统防线（40% · 13 项）", {
      x: 0.72, y: 1.18, w: 3.96, h: 0.3,
      fontSize: 11.4, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", margin: 0,
    });
    archBox(s, 0.78, 1.56, 3.84, 0.88, "域 1：Cluster Setup · 15%（5 项）", "NetPol / kube-bench CIS / Ingress TLS\nIMDS 169.254.169.254 / sha512sum", "blue");
    archBox(s, 0.78, 2.54, 3.84, 0.88, "域 2：Cluster Hardening · 15%（4 项）", "RBAC 最小权限 / ServiceAccount 治理\nAPI Server 访问收敛 / 集群版本升级", "cyan");
    archBox(s, 0.78, 3.52, 3.84, 0.88, "域 3：System Hardening · 10%（4 项）", "OS 减面 / 最小权限 IAM / 防火墙暴露\nAppArmor 与 Seccomp 内核加固", "slate");

    // 右侧：主战场（60%）
    s.addShape(SHAPE.ROUND_RECT, {
      x: 5.15, y: 1.08, w: 4.3, h: 3.46,
      rectRadius: 0.08, fill: { color: "FFFBEB" }, line: { color: C.accentWarm, width: 1.25 },
    });
    s.addText("工作负载、供应链与运行时主战场（60% · 13 项）", {
      x: 5.25, y: 1.18, w: 4.1, h: 0.3,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: "92400E", align: "center", margin: 0,
    });
    archBox(s, 5.38, 1.56, 3.84, 0.88, "域 4：Microservice Vulns · 20%（4 项）", "PSA restricted / Secret 与 etcd 加密\ngVisor RuntimeClass / Pod-to-Pod 加密", "green");
    archBox(s, 5.38, 2.54, 3.84, 0.88, "域 5：Supply Chain · 20%（4 项）", "镜像瘦身 / SBOM 认知 / 静态分析\nImagePolicyWebhook 与 Cosign 验签", "amber");
    archBox(s, 5.38, 3.52, 3.84, 0.88, "域 6：Runtime Security · 20%（5 项）", "Falco 行为分析 / 威胁检测 / 取证溯源\n容器不可变性 / API Server Audit 日志", "red");

    calloutBar(s, "备考重心：后三大域合计占 60%！把第 12–17 章与实验 12–17 刷透，就稳稳覆盖超过 85% 的分值。", 4.76);
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
