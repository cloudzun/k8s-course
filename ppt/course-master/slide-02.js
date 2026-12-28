// slide-02.js — 课程目录 1/2（v3.0 现代云原生母版）
const { C, SHAPE, FONT, sectionTitle, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "toc", index: 2, title: "课程目录（基础与核心）" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "课程目录（第一部分：基础与核心）", C.bgWhite, "Ch 01–10");
    const items = [
      ["01", "容器与云原生基础", "OCI · cgroups v2 · 概念前置"],
      ["02", "Kubernetes 概述与架构", "实验 01 前置 · 控制循环"],
      ["03", "集群安装与配置", "实验 01 · v1.38 + containerd 2.2"],
      ["04", "Pod 与容器", "实验 02 · 原生 Sidecar / Pod 资源"],
      ["05", "工作负载控制器", "实验 03 · Deployment / StatefulSet"],
      ["06", "调度与 Pod 放置", "实验 04 · 拓扑分布 / DRA"],
      ["07", "扩缩容与资源治理", "实验 05 · HPA / 原地垂直扩缩"],
      ["08", "配置管理", "实验 06 · ..data 原子热更新 / ESO"],
      ["09", "服务、负载均衡与网络", "实验 07 · Gateway API 主线"],
      ["10", "存储", "实验 08 · CSI / 动态供应 / 快照"],
    ];
    items.forEach((it, i) => {
      const y = 1.1 + i * 0.405;
      const bg = i % 2 ? C.bgWhite : C.bgLight;
      s.addShape(SHAPE.ROUND_RECT, {
        x: 0.6, y, w: 8.8, h: 0.355, rectRadius: 0.04,
        fill: { color: bg }, line: { color: C.borderLight, width: 0.5 },
      });
      s.addShape(SHAPE.RECT, {
        x: 0.6, y: y + 0.03, w: 0.055, h: 0.295,
        fill: { color: i >= 8 ? C.cyan : C.primary },
      });
      s.addText(it[0], {
        x: 0.78, y, w: 0.52, h: 0.355,
        fontSize: 11, fontFace: FONT.MONO, bold: true, color: C.primary, valign: "middle", margin: 0,
      });
      s.addText("第 " + it[0] + " 章  " + it[1], {
        x: 1.32, y, w: 4.15, h: 0.355,
        fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.textDark, valign: "middle", margin: 0,
      });
      s.addText(it[2], {
        x: 5.55, y, w: 3.68, h: 0.355,
        fontSize: 10.5, fontFace: FONT.SANS, color: C.textMid, align: "right", valign: "middle", margin: 0,
      });
    });
    slideFooter(s, "Kubernetes 容器云原生实战课程 v3.0 · 课程目录 1/2");
  }
};
