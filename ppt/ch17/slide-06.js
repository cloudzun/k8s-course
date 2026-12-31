// slide-06.js — 驱动模式与选型对比：Falco vs Tetragon
"use strict";
const { C, FONT, sectionTitle, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 6, title: "运行时引擎选型：Falco vs Tetragon" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "运行时引擎选型：Falco vs Tetragon", C.bgWhite, "选型对比");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.5 };
    const mkCol0 = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10, color: C.primaryDark, bold: true, valign: "middle", align: "center" });
    const mkCel = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" });

    s.addTable([
      [
        { text: "对比维度", options: hdr },
        { text: "Falco（modern_ebpf）", options: hdr },
        { text: "Tetragon（Cilium eBPF）", options: hdr },
      ],
      [
        { text: "核心定位", options: mkCol0(0) },
        { text: "检测与告警（Detect & Alert），生态最成熟", options: mkCel(0) },
        { text: "检测 + 内核态实时阻断（Detect & Enforce）", options: mkCel(0) },
      ],
      [
        { text: "策略语言", options: mkCol0(1) },
        { text: "人类可读 YAML（list / macro / rule），CKS 必考", options: mkCel(1) },
        { text: "Kubernetes CRD（TracingPolicy）", options: mkCel(1) },
      ],
      [
        { text: "拦截能力", options: mkCol0(2) },
        { text: "默认不阻断，经 Falcosidekick 异步隔离", options: mkCel(2) },
        { text: "可在内核态直接发送 SIGKILL 终止进程", options: mkCel(2) },
      ],
      [
        { text: "多数据源支持", options: mkCol0(3) },
        { text: "强（Syscall + K8s Audit + CloudTrail 插件）", options: mkCel(3) },
        { text: "聚焦内核进程、文件与网络生命周期事件", options: mkCel(3) },
      ],
      [
        { text: "误报风险", options: mkCol0(4) },
        { text: "低（只告警不杀进程，可先观察再收紧）", options: mkCel(4) },
        { text: "较高（阻断策略写错可能误杀核心业务）", options: mkCel(4) },
      ],
      [
        { text: "适用场景", options: mkCol0(5) },
        { text: "通用合规审计、SOC 联动与 CKS 认证标准", options: mkCel(5) },
        { text: "已部署 Cilium 且需内核级主动防御的高敏集群", options: mkCel(5) },
      ],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.15, w: 8.9, colW: [1.6, 3.65, 3.65],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.49,
    });

    warnBar(s, "决策原则：先可见、再可控、最后阻断。Falco 0.44 仅支持 modern_ebpf（首选）与 kmod（老旧内核回退）；需要主动 SIGKILL 再叠加 Tetragon。", 4.76);
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
