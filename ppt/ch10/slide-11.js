// slide-11.js — 分隔页：NetworkPolicy 微隔离与 IMDS 防护
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 11, title: "NetworkPolicy 微隔离与 IMDS 防护" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 03", "NetworkPolicy 微隔离与 IMDS 防护", [
      "默认全通 → 白名单制的三条铁律与多策略并集（OR）语义",
      "头号陷阱：短横线 - 决定 AND / OR，Egress 必放行 DNS 53",
      "云节点元数据服务（169.254.169.254/32）SSRF 凭据窃取与阻断",
      "端到端全链路走查与分层二分排障法",
    ]);
  },
};
