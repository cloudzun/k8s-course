// slide-01.js — 第 15 章封面
const { C, SHAPE, FONT, topAccentBar, bottomAccentBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "cover", index: 1, title: "操作系统、内核加固与微服务隔离" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.darkBg };
    topAccentBar(s, C.cyan);
    bottomAccentBar(s, C.primary);
    // 右侧深蓝装饰面板
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 1.4, h: 5.505, fill: { color: "1E3A8A" } });
    s.addShape(SHAPE.RECT, { x: 8.6, y: 0.06, w: 0.06, h: 5.505, fill: { color: C.cyan } });
    // 顶部徽章
    pillTag(s, 0.9, 0.78, 1.55, "CHAPTER 15", "1E3A8A", "93C5FD");
    pillTag(s, 2.6, 0.78, 2.6, "K8s v1.38 · Ubuntu 24.04", "064E3B", "6EE7B7");
    pillTag(s, 5.35, 0.78, 2.05, "CKS 域 3 / 域 4", "312E81", "C7D2FE");
    // 主标题
    s.addShape(SHAPE.RECT, { x: 0.9, y: 1.48, w: 0.07, h: 1.98, fill: { color: C.cyan } });
    s.addText("操作系统、内核加固\n与微服务隔离", {
      x: 1.2, y: 1.42, w: 7.1, h: 1.32,
      fontSize: 34, fontFace: FONT.SANS, bold: true, color: C.textLight,
      margin: 0, valign: "middle", lineSpacingMultiple: 1.15,
    });
    s.addText("OS 减面与 SSH · 端口审计与防火墙 · AppArmor / Seccomp · gVisor 沙箱 · WireGuard & mTLS", {
      x: 1.2, y: 2.86, w: 7.1, h: 0.72,
      fontSize: 13.5, fontFace: FONT.SANS, color: "CBD5E1",
      margin: 0, valign: "middle", lineSpacingMultiple: 1.35,
    });
    // 底部信息条
    s.addShape(SHAPE.RECT, { x: 0.9, y: 4.35, w: 7.3, h: 0.02, fill: { color: "334155" } });
    s.addText("Kubernetes 容器云原生实战课程 v3.0   |   配套：实验 15（Lab 1–5）", {
      x: 0.9, y: 4.55, w: 7.3, h: 0.4,
      fontSize: 11.5, fontFace: FONT.SANS, color: "94A3B8", margin: 0, valign: "middle",
    });
  },
};
