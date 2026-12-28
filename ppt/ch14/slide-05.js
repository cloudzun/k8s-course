// slide-05.js — 分隔页 02
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 5, title: "节点管理流程" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "02", "节点管理流程", [
      "维护窗口四步曲：cordon → drain → 维护 → uncordon",
      "Drain 卡住处理：本地卷 / PDB 拦截 / 安全开关精确语义",
      "PDB 保护边界与“单副本 minAvailable: 1 锁死 drain”典型反例"
    ]);
  }
};
