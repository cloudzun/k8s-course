// slide-11.js — 分隔页：强隔离沙箱容器与东西向通信加密
const { divider, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 11, title: "强隔离沙箱容器与东西向通信加密" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 03", "沙箱运行时与东西向通信加密", [
      "告别不可信多租户共享内核：gVisor (runsc) 与 Kata Containers 选型",
      "containerd 2.x (version = 3) 与 RuntimeClass 解耦调度链路",
      "Pod-to-Pod 加密：Calico WireGuard + Istio STRICT mTLS + Cilium 对照",
    ]);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · CKS 域 4（20%）", true);
  },
};
