// slide-05.js — 分隔页：Service 稳定入口与四层负载均衡
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 5, title: "Service：稳定入口与四层负载均衡" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 01", "Service：稳定入口与四层负载均衡", [
      "EndpointSlice + kube-proxy：内核态 DNAT 转发原理",
      "三种内核后端演进：iptables、IPVS 与 nftables（GA）",
      "四种 Service 类型、Headless 服务与多端口命名",
    ]);
  },
};
