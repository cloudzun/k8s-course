// slide-03.js — 分隔页 01
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 3, title: "可观测性四大信号全景" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "01", "可观测性四大信号全景", [
      "Metrics（指标）：系统状态与用量是否异常？",
      "Logs（日志）：应用内部具体说了什么？",
      "Traces（追踪）：请求在微服务链路慢在哪一环？",
      "Events（事件）：集群对象刚才发生了什么状态变化？"
    ]);
  }
};
