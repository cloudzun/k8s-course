// slide-12.js — 强隔离沙箱：gVisor vs Kata 与 RuntimeClass（calloutBar #2）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 12, title: "强隔离沙箱与 RuntimeClass" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "强隔离沙箱：gVisor · Kata 与 RuntimeClass", C.bgLight, "CKS 域 4");

    // 顶部链路框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.06, w: 8.9, h: 1.46,
      rectRadius: 0.06, fill: { color: C.bgWhite }, line: { color: C.border, width: 1 },
    });
    s.addText("RuntimeClass 解耦调度链路（containerd 2.x / version = 3）", {
      x: 0.72, y: 1.12, w: 8.5, h: 0.24,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    archBox(s, 0.72, 1.42, 1.66, 0.96, "Pod 清单", "runtimeClassName:\ngvisor", "amber");
    arrowRight(s, 2.43, 1.79, 0.3, "映射", C.primary);
    archBox(s, 2.78, 1.42, 1.88, 0.96, "RuntimeClass", "handler: runsc\nnodeSelector + overhead", "blue");
    arrowRight(s, 4.71, 1.79, 0.3, "CRI", C.cyan);
    archBox(s, 5.06, 1.42, 2.02, 0.96, "containerd 2.4.x", "io.containerd.cri.v1.runtime\nruntimes.runsc", "cyan");
    arrowRight(s, 7.13, 1.79, 0.3, "shim", C.accent);
    archBox(s, 7.48, 1.42, 1.8, 0.96, "gVisor runsc", "Sentry 用户态内核\n仅透传 50–70 syscall", "green");

    // 下部：三方选型对比表
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.6 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.9, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.9, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.0, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "对比维度", options: hdr }, { text: "标准 runc", options: hdr }, { text: "gVisor（runsc · 实操）", options: hdr }, { text: "Kata Containers（对照）", options: hdr }],
      [{ text: "核心技术", options: mkF(0) }, { text: "共享宿主机内核", options: celA }, { text: "Go 用户态内核 Sentry + Gofer", options: celB }, { text: "轻量 MicroVM 独立内核", options: celA }],
      [{ text: "硬件虚拟化", options: mkF(1) }, { text: "不需要", options: celB }, { text: "不需要（通用云虚机直跑）", options: celA }, { text: "需 /dev/kvm 或嵌套虚拟化", options: celB }],
      [{ text: "启动 / 内存", options: mkF(0) }, { text: "毫秒级 / 极低", options: celA }, { text: "数十 ms / 约 15–50 MB", options: celB }, { text: "百 ms–秒级 / 50–150 MB", options: celA }],
      [{ text: "内核兼容性", options: mkF(1) }, { text: "100% 原生", options: celB }, { text: "良好（重 I/O 略有损耗）", options: celA }, { text: "接近 100% 原生内核语义", options: celB }],
      [{ text: "适用场景", options: mkF(0) }, { text: "可信内部服务 / DB", options: celA }, { text: "无 KVM 云机不可信代码/AI 沙箱", options: celB }, { text: "金融强监管 / 需完整内核", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 2.66, w: 8.9, colW: [1.3, 1.9, 2.9, 2.8],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.34,
    });

    // 金句条 calloutBar #2
    calloutBar(s, "升级避坑：containerd 2.x（version = 3）CRI 插件 ID 已改为 io.containerd.cri.v1.runtime，建议配置 overhead.podFixed 防高密 OOM。", 4.8);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
