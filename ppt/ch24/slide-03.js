// slide-03.js — 分隔页 01
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 3, title: "传统 Device Plugin 痛点与 DRA 架构" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 01", "传统 Device Plugin 痛点与 DRA 架构", [
      "纯整数扩展资源 nvidia.com/gpu 的三大结构性硬伤",
      "DRA 四大对象协作：DeviceClass / ResourceSlice / ResourceClaim / Template",
      "K8s v1.38 三项 GA：可分区设备、可消耗共享容量与绑定条件",
    ]);
  }
};
