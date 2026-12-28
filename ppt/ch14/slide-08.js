// slide-08.js — 分隔页 03
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 8, title: "集群升级：v1.37 → v1.38" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "03", "集群升级：kubeadm v1.37 → v1.38", [
      "版本偏斜策略：每次仅升 1 个次版本，控制面先行",
      "主控制面用 upgrade apply，其余节点一律用 upgrade node",
      "升级中三层业务保障：PDB + 优雅终止 + 多副本",
      "Addons 核对：Calico / CoreDNS / Envoy Gateway（替代 ingress-nginx）"
    ]);
  }
};
