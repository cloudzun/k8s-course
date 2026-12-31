// slide-03.js — 分隔页 01
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 3, title: "平台扩展基石：从内置对象到 CRD" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 01", "平台扩展基石：从内置对象到 CRD", [
      "内置资源的表达边界：Pod / Deployment 管容器，管不住业务运维意图",
      "四层抽象演进：脚本 → Helm/Kustomize → CRD + Operator → GitOps",
      "CRD 深度解析：Schema 强校验、多版本演进与 CEL 跨字段规则",
    ]);
  }
};
