// slide-14.js — 分隔页 19.4
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 14, title: "版本陷阱与备考路线图" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "19.4", "版本陷阱与备考路线图", [
      "v1.37 → v1.38 关键语法与生态差异（含 Helm v4 参数变更）",
      "考场 7 大高频无声扣分项逐一排雷",
      "4–6 周备考冲刺路线图与考前 24 小时自检清单"
    ]);
  }
};
