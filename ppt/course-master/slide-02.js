// slide-02.js — 课程目录 1/2（v4.0 模块一–四 · Ch 01–13）
const { C, SHAPE, FONT, sectionTitle, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "toc", index: 2, title: "课程目录（模块一至四）" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "课程目录（上）：模块一至四", C.bgWhite, "Ch 01–13");
    const items = [
      ["01", "容器与云原生基础", "Core · CKAD · CKS", "实验 01 · Dockerfile / nerdctl", C.primary],
      ["02", "Kubernetes 概述与架构", "Core", "无独立手册 · 控制循环", C.primary],
      ["03", "集群安装、配置与二进制校验", "CKA · CKS", "实验 03 · v1.38 + sha512", C.primary],
      ["04", "Pod、多容器设计模式与生命周期", "Core · CKAD", "实验 04 · Sidecar / Adapter", C.cyan],
      ["05", "工作负载控制器与原生发布策略", "Core · CKAD", "实验 05 · 蓝绿 / 金丝雀", C.cyan],
      ["06", "调度器与高级调度策略", "Core · CKA", "实验 06 · 拓扑分布 / 亲和", C.cyan],
      ["07", "自动扩缩与资源治理", "Core · CKA · CKAD", "实验 07 · HPA / 原地扩缩", C.cyan],
      ["08", "配置管理：ConfigMap 与 Secret", "Core · CKAD · CKS", "实验 08 · 原子热更新 / ESO", C.cyan],
      ["09", "集群内部网络、Service 与 CoreDNS", "Core · CKA · CKAD", "实验 09 · Service / DNS", C.accent],
      ["10", "南北向流量与 NetworkPolicy", "Core·CKA·CKAD·CKS", "实验 10 · Gateway / Traefik", C.accent],
      ["11", "持久化存储与 CSI", "Core · CKA · CKAD", "实验 11 · PV / PVC / local-path", C.accent],
      ["12", "认证、授权与 SA 最小权限", "Core·CKA·CKAD·CKS", "实验 12 · RBAC / Headlamp", C.accentWarm],
      ["13", "准入控制（PSA / CEL）与容器安全", "Core·CKA·CKAD·CKS", "实验 13 · PSA / SecurityCtx", C.accentWarm],
    ];
    items.forEach((it, i) => {
      const y = 1.02 + i * 0.32;
      const bg = i % 2 ? C.bgWhite : C.bgLight;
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
    slideFooter(s, "Kubernetes 容器云原生实战课程 v4.0 · 目录 1/2（一 基础｜二 工作负载｜三 网络存储｜四 安全基础）");
  }
};
