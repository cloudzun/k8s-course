// slide-09.js — SBOM 开放标准：SPDX vs CycloneDX 与 VEX（calloutBar #2）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 9, title: "SBOM 标准与离线漏洞溯源" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "SBOM：SPDX · CycloneDX 与 VEX 治理", C.bgWhite, "物料清单");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.6 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.9, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.9, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.0, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "对比维度", options: hdr }, { text: "SPDX（Linux Foundation / ISO 5962）", options: hdr }, { text: "CycloneDX（OWASP 基金会）", options: hdr }],
      [{ text: "起源侧重", options: mkF(0) }, { text: "开源许可证合规与法务审计（packages 数组）", options: celA }, { text: "应用安全与漏洞分析（components 数组 + purl）", options: celB }],
      [{ text: "典型格式", options: mkF(1) }, { text: "spdx-json / spdx-tag-value / spdx-xml", options: celB }, { text: "cyclonedx-json / cyclonedx-xml", options: celA }],
      [{ text: "扩展能力", options: mkF(0) }, { text: "许可证表达式、文件归属校验与包关系", options: celA }, { text: "原生内嵌 VEX、依赖图谱、CBOM / ML-BOM", options: celB }],
      [{ text: "K8s 生态", options: mkF(1) }, { text: "K8s 官方发版采用（sigs.k8s.io/bom）", options: celB }, { text: "CI 安全扫描与 Dependency-Track 首选", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.08, w: 8.9, colW: [1.3, 3.85, 3.75],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.36,
    });

    // 解耦复查流程图
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 3.06, w: 8.9, h: 1.56,
      rectRadius: 0.06, fill: { color: C.bgLight }, line: { color: C.border, width: 1 },
    });
    s.addText("SBOM 与漏洞扫描解耦：新 CVE 爆发时，无需重拉历史镜像即可秒级定位爆炸半径", {
      x: 0.72, y: 3.14, w: 8.5, h: 0.24,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    archBox(s, 0.72, 3.46, 1.48, 0.96, "OCI 镜像", "锁定 @sha256\nOS + 语言依赖", "blue");
    arrowRight(s, 2.25, 3.83, 0.28, "生成", C.primary);
    archBox(s, 2.58, 3.46, 1.58, 0.96, "Syft / Trivy / bom", "导出 SPDX 或\nCycloneDX JSON", "amber");
    arrowRight(s, 4.21, 3.83, 0.28, "归档", C.accentWarm);
    archBox(s, 4.54, 3.46, 1.48, 0.96, "OCI 资产库", "静态 SBOM 留存\n（不依赖原镜像）", "green");
    arrowRight(s, 6.07, 3.83, 0.28, "碰撞", C.cyan);
    archBox(s, 6.4, 3.46, 1.38, 0.96, "trivy sbom", "接入最新 CVE 库\n离线二次扫描", "blue");
    arrowRight(s, 7.83, 3.83, 0.24, "", C.accent);
    archBox(s, 8.12, 3.46, 1.16, 0.96, "VEX 研判", "升级重建\n或豁免跟踪", "slate");

    // 金句条 calloutBar #2
    calloutBar(s, "VEX 四状态消除告警噪音：affected（受影响）/ not_affected（未调用或已回移补丁）/ fixed（已修复）/ under_investigation（排查中）。", 4.8);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
