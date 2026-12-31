// slide-01.js — 课程总封面（v4.0 三证合一现代云原生设计系统）
const { C, SHAPE, FONT, topAccentBar, bottomAccentBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "cover", index: 1, title: "课程总封面" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.darkBg };
    topAccentBar(s, C.cyan);
    bottomAccentBar(s, C.primary);

    // 右侧深蓝装饰面板（全套视觉母版统一）
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 1.4, h: 5.505, fill: { color: "1E3A8A" } });
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 0.06, h: 5.505, fill: { color: C.cyan } });

    // 顶部版本与认证徽章
    pillTag(s, 0.9, 0.72, 2.05, "COURSE MASTER · v4.0", "1E3A8A", "93C5FD");
    pillTag(s, 3.1, 0.72, 2.25, "CKA + CKAD + CKS", "064E3B", "6EE7B7");
    pillTag(s, 5.5, 0.72, 2.15, "26 章 · 8 大模块", "312E81", "C7D2FE");

    // 主标题区
    s.addShape(SHAPE.RECT, { x: 0.9, y: 1.42, w: 0.07, h: 2.0, fill: { color: C.cyan } });
    s.addText("Kubernetes 容器云原生实战课程", {
      x: 1.2, y: 1.42, w: 7.15, h: 0.9,
      fontSize: 34, fontFace: FONT.SANS, bold: true, color: C.textLight, margin: 0, valign: "middle"
    });
    s.addText("一核三轨（Core + CKA / CKAD / CKS）三证合一工程化体系", {
      x: 1.2, y: 2.38, w: 7.15, h: 0.48,
      fontSize: 16, fontFace: FONT.SANS, color: "93C5FD", margin: 0, valign: "middle"
    });
    s.addText("26 章深度教材  ｜  23 本实验手册（130 个 Lab） ｜  章与实验 1:1 严格对齐", {
      x: 1.2, y: 2.98, w: 7.15, h: 0.46,
      fontSize: 13.5, fontFace: FONT.SANS, color: "E2E8F0", margin: 0, valign: "middle"
    });

    // 底部基线信息条
    s.addShape(SHAPE.RECT, { x: 0.9, y: 4.25, w: 7.3, h: 0.02, fill: { color: "334155" } });
    s.addText("基线栈：Kubernetes v1.38 · containerd 2.4 · Calico v3.32.4 · Envoy Gateway v1.10 · Traefik · Helm v4.3", {
      x: 0.9, y: 4.44, w: 7.3, h: 0.36,
      fontSize: 10.6, fontFace: FONT.SANS, color: "CBD5E1", margin: 0, valign: "middle"
    });
    s.addText("Ubuntu 24.04 LTS · 3 节点真实集群基线 · 教材 / 实验 / 课件三位一体", {
      x: 0.9, y: 4.82, w: 7.3, h: 0.3,
      fontSize: 10.5, fontFace: FONT.SANS, color: "94A3B8", margin: 0, valign: "middle"
    });
  }
};
