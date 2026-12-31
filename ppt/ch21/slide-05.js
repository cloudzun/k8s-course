// slide-05.js — 工具链定位与演进
const { C, FONT, sectionTitle, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 5, title: "工具链的定位" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "工具链定位：打包、定制与持续调和", C.bgLight, "生态分工");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 12.5 };
    const celA = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 11.5, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 11.5, color: C.textDark, valign: "middle" };
    const mkF = (i, c) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.SANS, fontSize: 12.5, color: c || C.primary, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "工具 / 模式", options: hdr }, { text: "核心职责与定位", options: hdr }, { text: "类比 / 典型场景", options: hdr }],
      [{ text: "Helm v4", options: mkF(0, C.primary) }, { text: "打包与发布：资源模板 + 默认值打包为 Chart（OCI 分发），一条命令安装 / 升级 / 回滚", options: celA }, { text: "Linux apt / yum · 第三方组件", options: celA }],
      [{ text: "Kustomize", options: mkF(1, C.cyan) }, { text: "无模板环境定制：YAML 保持原样，以 base + overlay 补丁叠加表达差异", options: celB }, { text: "配置 Patch · 内部多环境", options: celB }],
      [{ text: "GitOps", options: mkF(2, C.accent) }, { text: "持续交付闭环：Argo CD / Flux 集群内拉取 Git 声明状态，自动比对与自愈", options: celA }, { text: "应用级控制循环 · 生产规范", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.6, y: 1.25, w: 8.8, colW: [1.6, 4.9, 2.3],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: [0.46, 0.72, 0.72, 0.72],
    });
    card(s, 0.6, 4.15, 8.8, 1.0, C.accent);
    s.addText("黄金组合：Helm 负责“封装与分发”，Kustomize 负责“环境差异 Patch”，GitOps 负责“集群内持续同步与防漂移”。", {
      x: 0.9, y: 4.3, w: 8.25, h: 0.4,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.textDark, valign: "middle", margin: 0
    });
    s.addText("注：2026–2027 新版 CKA 考纲已显式强化 Helm 与 Kustomize 实操权重（实验 21 全流程必练）。", {
      x: 0.9, y: 4.72, w: 8.25, h: 0.3,
      fontSize: 11, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0
    });
    slideFooter(s, "第 21 章 Helm v4 与 Kustomize");
  }
};
