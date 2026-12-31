// slide-14.js — 分隔页 03
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 14, title: "可靠性工程与 SRE 运营规范" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "03", "可靠性工程与 SRE 运营规范", [
      "发布与下线：滚动更新 0/1 调优 + 优雅终止全时序（消除 502 竞态）",
      "驱逐保护：PodDisruptionBudget (PDB) 数学计算与自愿中断边界",
      "主动演练：混沌工程三步最小实践",
      "SRE 制度化：SLO / Error Budget 月度预算、Burn Rate 与无指责复盘"
    ]);
  }
};
