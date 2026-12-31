// slide-08.js — 分隔页：SBOM 物料清单与静态安全分析
const { divider, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 8, title: "SBOM 物料清单与静态安全分析" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 02", "SBOM 物料清单与静态安全分析", [
      "SPDX 与 CycloneDX 两大开放标准及 VEX 可利用性研判",
      "将“成分清单”与“漏洞扫描”解耦：新 CVE 爆发秒级溯源",
      "静态分析三件套：Trivy · Kubesec · KubeLinter 协同左移",
    ]);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · CKS 域 5（20%）", true);
  },
};
