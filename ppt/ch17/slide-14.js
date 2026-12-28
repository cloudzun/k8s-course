// slide-14.js — Helm vs Kustomize 选型与生产组合
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 14, title: "Helm vs Kustomize 对比" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Helm vs Kustomize：选型矩阵与生产组合", C.bgLight);
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 12 };
    const cA = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 11.2, color: C.textDark, valign: "middle" };
    const cB = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 11.2, color: C.textDark, valign: "middle" };
    const mF = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.SANS, fontSize: 11.2, color: C.primary, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "维度", options: hdr }, { text: "Helm v4", options: hdr }, { text: "Kustomize", options: hdr }],
      [{ text: "核心机制", options: mF(0) }, { text: "Go Template + values 渲染", options: cA }, { text: "base + overlay 声明式补丁（无模板）", options: cA }],
      [{ text: "分发与复用", options: mF(1) }, { text: "强（OCI Chart 仓库、版本化签名）", options: cB }, { text: "弱（通常随代码仓目录引用）", options: cB }],
      [{ text: "版本与回滚", options: mF(2) }, { text: "强（Release revision + 一键 rollback）", options: cA }, { text: "无内置状态（依赖 Git revert）", options: cA }],
      [{ text: "学习曲线", options: mF(3) }, { text: "中（需熟悉模板函数与缩进）", options: cB }, { text: "低（纯 YAML + 内置 kubectl -k）", options: cB }],
      [{ text: "依赖管理", options: mF(4) }, { text: "原生支持（Chart.yaml / Chart.lock）", options: cA }, { text: "无依赖解析机制", options: cA }],
      [{ text: "典型场景", options: mF(5) }, { text: "安装第三方组件、对外分发软件产品", options: cB }, { text: "内部业务服务多环境差异定制", options: cB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.6, y: 1.18, w: 8.8, colW: [1.65, 3.6, 3.55],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: [0.44, 0.48, 0.48, 0.48, 0.48, 0.48, 0.48],
    });
    calloutBar(s, "生产组合模式：Helm 打包/引用第三方 Chart（如 Envoy Gateway）+ Kustomize helmCharts/patches 叠加强制环境差异。", 4.76);
    slideFooter(s, "第 17 章 Helm v4 与 Kustomize");
  }
};
