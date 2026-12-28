// slide-03.js — 分隔页 01
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 3, title: "排障方法论" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "01", "排障方法论：先有框架再敲命令", [
      "五层分层排障决策树：Node → Pod → Container → Network → Storage",
      "证据链思维：现象 → 事件 → 日志 → 追踪 → 指标 → 根因",
      "三条排障铁律与高压 10 分钟快速分诊清单"
    ]);
  }
};
