// slide-05.js — 分隔页 19.2
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 5, title: "高频增量考点与五大域速查" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "19.2", "高频增量考点与五大域速查", [
      "三大增量焦点：Gateway API（3–5 题）· Helm v4/Kustomize · CRD/Operator",
      "五大域权重：域 1 架构 25% · 域 2 负载 15% · 域 3 网络 20%",
      "核心重心：域 4 存储 10% · 域 5 故障排查 30%（第一高权）"
    ]);
  }
};
