// slide-11.js — 分隔页 19.3
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 11, title: "极速答题技巧" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "19.3", "极速答题技巧（2 小时榨出 3 小时效率）", [
      "开考 2 分钟环境初始化：alias + $do + vim + 了解 kuberc (v1.38 GA)",
      "dry-run 生成骨架 · jsonpath / custom-columns · tmux 分屏",
      "时间管理 + context 切换 + 非嵌套 SSH 纪律"
    ]);
  }
};
