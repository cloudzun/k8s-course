// slide-07.js — 分隔页 02
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 7, title: "Operator 调和循环与生态分工" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 02", "Operator 调和循环与生态分工", [
      "Operator = CRD + 自定义控制器：把资深 SRE 手册变成常驻程序",
      "Informer → Event Handler → WorkQueue → 幂等 Reconcile()",
      "Level 1–5 成熟度模型与 Helm（部署态）/ Operator（运行态）分工",
    ]);
  }
};
