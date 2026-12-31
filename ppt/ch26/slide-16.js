// slide-16.js — 4–6 周备考路线图与本章小结
"use strict";
const { C, FONT, sectionTitle, archBox, arrowRight, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 16, title: "备考路线图与考前自检" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "4–6 周备考路线图与本章小结", C.bgLight, "冲刺收官");

    // 顶部三阶段路线图
    archBox(s, 0.55, 1.06, 2.75, 0.88, "阶段一 · 第 1–2 周", "平台与系统加固\nNetPol / CIS / AppArmor / gVisor", "blue");
    arrowRight(s, 3.36, 1.39, 0.24, "", C.primary);
    archBox(s, 3.66, 1.06, 2.75, 0.88, "阶段二 · 第 3–4 周", "供应链与运行时攻坚\nTrivy / Webhook / Falco / Audit", "amber");
    arrowRight(s, 6.47, 1.39, 0.24, "", C.accentWarm);
    archBox(s, 6.77, 1.06, 2.68, 0.88, "阶段三 · 第 5–6 周", "全真模拟与急救训练\nKiller.sh × 2 + 90s 救回 apiserver", "green");

    // 中部周次规划表
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.4 };
    const mkW = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, color: C.primaryDark, bold: true, align: "center", valign: "middle" });
    const mkG = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle" });
    const mkR = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.6, color: C.primary, align: "center", valign: "middle" });

    s.addTable([
      [{ text: "周次", options: hdr }, { text: "核心学习与实操目标", options: hdr }, { text: "对应章节 / 实验", options: hdr }],
      [{ text: "第 1 周", options: mkW(0) }, { text: "default-deny + IMDS 阻断、Ingress TLS、sha512 校验、RBAC / SA 收紧", options: mkG(0) }, { text: "Ch03/10/12 · 实验 03/10/12", options: mkR(0) }],
      [{ text: "第 2 周", options: mkW(1) }, { text: "kube-bench 修复、etcd 静态加密、PSA、AppArmor / Seccomp、gVisor 与 mTLS", options: mkG(1) }, { text: "Ch13/14/15 · 实验 13/14/15", options: mkR(1) }],
      [{ text: "第 3 周", options: mkW(2) }, { text: "镜像瘦身、Trivy 漏洞/配置扫描、SBOM、Kubesec / KubeLinter、Cosign 验签", options: mkG(2) }, { text: "Ch01/16 · 实验 01/16", options: mkR(2) }],
      [{ text: "第 4 周", options: mkW(3) }, { text: "ImagePolicyWebhook 全链路、Falco 规则、节点取证、Audit Policy 与 jq 溯源", options: mkG(3) }, { text: "Ch16/17 · 实验 16/17", options: mkR(3) }],
      [{ text: "第 5–6 周", options: mkW(4) }, { text: "端到端合规验收、2 次 Killer.sh 模拟考、错题复盘与 apiserver 急救演练", options: mkG(4) }, { text: "Ch23/26 · 实验 23", options: mkR(4) }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 2.1, w: 8.9, colW: [1.1, 5.65, 2.15],
      border: { type: "solid", pt: 0.4, color: C.border }, rowH: 0.4,
    });

    // 底部自检金句条（全章第 3 处 calloutBar）
    calloutBar(s, "考前通关达标线：不翻笔记手写 IMDS/EncryptionConfig，90 秒内用 crictl logs 救回 apiserver，Killer.sh 稳定 65%+！", 4.76);
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
