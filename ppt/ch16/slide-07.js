// slide-07.js — 分隔页 02
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 7, title: "五大经典故障树与排障利器" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "02", "五大经典故障树与排障利器", [
      "五大高频故障全景速查：Pending / ImagePull / CrashLoop / Service / NotReady",
      "CrashLoopBackOff 退出码全解与二分决策路径",
      "kubectl debug 三种官方路径（临时容器 / 副本 / 节点调试）与 crictl",
      "Service / Gateway 502/503 二分排查与存储层挂载故障"
    ]);
  }
};
