// slide-06.js — 分隔页 18.2
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 6, title: "逐层落地（全书机制总装）" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "18.2", "逐层落地（全书机制总装）", [
      "数据层：Secret + Headless Service + MySQL StatefulSet（PVC 模板）",
      "应用层与访问层：Deployment + Service + Gateway API（HTTPRoute）",
      "弹性与保护层：HPA + PDB + 探针 / preStop + NetworkPolicy"
    ]);
  }
};
