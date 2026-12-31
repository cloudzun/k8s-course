// slide-11.js — 分隔页：集群 DNS（CoreDNS）与服务发现
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 11, title: "集群 DNS（CoreDNS）与服务发现" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 02", "集群 DNS（CoreDNS）与服务发现", [
      "Pod /etc/resolv.conf 自动注入 CoreDNS 地址与搜索域",
      "四级域名解析写法与跨命名空间作用域陷阱",
      "options ndots:5 外网域名放大效应与 NodeLocal DNSCache 调优",
    ]);
  },
};
