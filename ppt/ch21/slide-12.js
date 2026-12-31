// slide-12.js — 分隔页 17.3
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 12, title: "Kustomize 与 GitOps 持续交付" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "17.3", "Kustomize 与 GitOps 持续交付", [
      "Kustomize：无需模板语言，base + overlay 叠加差异补丁",
      "生产最佳组合：Helm 封装基础包 + Kustomize 管环境 Overlay",
      "GitOps 闭环：Argo CD / Flux 拉取式自动比对与漂移自愈"
    ]);
  }
};
