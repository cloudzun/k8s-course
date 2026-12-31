// slide-08.js — 分隔页 02
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 8, title: "Gang Scheduling 分布式训练防死锁" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 02", "Gang Scheduling 分布式训练防死锁", [
      "为什么逐个 Pod 贪心调度会让多机多卡训练陷入死锁",
      "All-or-Nothing 成组语义：凑不齐 minMember，一张卡也不锁死",
      "上游 PodGroup、Volcano 与 Kueue 多租户配额队列选型",
    ]);
  }
};
