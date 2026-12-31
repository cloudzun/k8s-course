// slide-10.js — 静态分析三件套：Trivy / Kubesec / KubeLinter
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 10, title: "静态分析三件套选型" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "静态安全分析：Trivy · Kubesec · KubeLinter", C.bgLight, "左移三件套");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.4 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle", align: "center" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle", align: "center" };
    const celAL = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.6, color: C.textDark, valign: "middle" };
    const celBL = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.6, color: C.textDark, valign: "middle" };
    const mkT = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.0, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "工具", options: hdr }, { text: "镜像 CVE", options: hdr }, { text: "密钥泄露", options: hdr }, { text: "Dockerfile", options: hdr }, { text: "K8s YAML", options: hdr }, { text: "输出形态与核心定位", options: hdr }],
      [{ text: "Trivy", options: mkT(0) }, { text: "✅ 强", options: celA }, { text: "✅ 支持", options: celA }, { text: "✅ config", options: celA }, { text: "✅ config", options: celA }, { text: "漏洞+SBOM+IaC 全能首选", options: celAL }],
      [{ text: "Kubesec", options: mkT(1) }, { text: "❌", options: celB }, { text: "❌", options: celB }, { text: "❌", options: celB }, { text: "✅ 专精", options: celB }, { text: "定量风险打分（负分/正分）", options: celBL }],
      [{ text: "KubeLinter", options: mkT(0) }, { text: "❌", options: celA }, { text: "❌", options: celA }, { text: "✅ 支持", options: celA }, { text: "✅ 专精", options: celA }, { text: "团队规范与可靠性最佳实践", options: celAL }],
      [{ text: "Checkov/OPA", options: mkT(1) }, { text: "❌", options: celB }, { text: "部分", options: celB }, { text: "✅ 支持", options: celB }, { text: "✅ 支持", options: celB }, { text: "多云策略即代码（延伸）", options: celBL }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.08, w: 8.9, colW: [1.3, 0.9, 0.9, 1.0, 1.0, 3.8],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.36,
    });

    codeBlock(s, 0.55, 3.06, 4.42, 1.56,
`# Kubesec JSON 评分输出（score <= 0 阻断）
{
  "object": "Deployment/bad-web.default",
  "score": -30,
  "scoring": {
    "critical": [{ "id": "Privileged", "points": -30 }],
    "advise": [{ "id": "ReadOnlyRootFilesystem", "points": 1 }]
  }
}`, 8.1);

    codeBlock(s, 5.13, 3.06, 4.32, 1.56,
`# .kube-linter.yaml（可定制规则启停）
checks:
  doNotAutoAddDefaults: false
  include:
    - "run-as-non-root"
    - "no-read-only-root-fs"
    - "drop-net-raw-capability"
  exclude:
    - "unset-memory-requirements" # 需评审记录`, 8.2);

    warnBar(s, "切勿混为一谈：Trivy 扫镜像 CVE，IaC 工具查声明配置——零 CVE 的纯净镜像若开了 privileged: true 照样打穿宿主机。", 4.8);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
