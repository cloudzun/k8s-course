// slide-03.js — 分隔页 18.1
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 3, title: "从需求到全链路架构设计" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "18.1", "从需求到全链路架构设计", [
      "需求拆解：域名访问 · 发文持久 · 高可用弹性 · 东西向隔离",
      "现代入口升级：采用 Gateway API（Envoy Gateway v1.10）",
      "核心原则：无状态应用与有状态数据彻底分离"
    ]);
  }
};
